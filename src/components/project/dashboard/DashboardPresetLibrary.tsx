import { useEffect, useId, useState } from 'react'
import {
  copyDashboardPreset, dashboardPresetHasChanges, deleteDashboardPreset, listDashboardPresets, listStudioDashboardPresets,
  saveDashboardPreset, updateDashboardPreset, type DashboardPreset, type DashboardPresetProject,
} from '@/lib/dashboard/presets'
import { DASHBOARD_NAME_LENGTH } from '@/lib/dashboard/setup'
import type { ProjectApiSettings } from '@/types'

interface DashboardPresetLibraryProps {
  settings: ProjectApiSettings
  project?: DashboardPresetProject
  canSave: boolean
  savingSettings: boolean
  onApply: (preset: DashboardPreset) => Promise<void>
}

const presetScopes = ['studio', 'project', 'browser'] as const
type PresetScope = (typeof presetScopes)[number]
const scopeLabels: Record<PresetScope, string> = {
  studio: 'All Studio projects', project: 'This project', browser: 'This browser',
}

export function DashboardPresetLibrary({ settings, project, canSave, savingSettings, onApply }: DashboardPresetLibraryProps) {
  const id = useId()
  const projectId = project?.id
  const projectFolder = project?.folder
  const [libraries, setLibraries] = useState<Record<PresetScope, DashboardPreset[]>>({ studio: [], project: [], browser: [] })
  const [studioAvailable, setStudioAvailable] = useState(false)
  const [selected, setSelected] = useState<string>()
  const [name, setName] = useState('')
  const [saveScope, setSaveScope] = useState<PresetScope>()
  const [action, setAction] = useState<'save' | 'update' | 'delete' | null>(null)
  const [busy, setBusy] = useState(true)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let mounted = true
    const projectPresets = projectId && projectFolder
      ? listDashboardPresets({ id: projectId, folder: projectFolder })
      : Promise.resolve([])
    Promise.allSettled([listStudioDashboardPresets(), projectPresets, listDashboardPresets()]).then(([studio, shared, local]) => {
      if (!mounted) return
      const studioPresets = studio.status === 'fulfilled' ? studio.value : null
      setStudioAvailable(studioPresets !== null)
      setLibraries({
        studio: studioPresets ?? [],
        project: shared.status === 'fulfilled' ? shared.value : [],
        browser: local.status === 'fulfilled' ? local.value : [],
      })
      if (studio.status === 'rejected') setError('Could not open the Studio preset library.')
      else if (shared.status === 'rejected') setError('Could not open the project’s preset library.')
      else if (local.status === 'rejected') setError('Could not open this browser’s preset library.')
      setBusy(false)
    })
    return () => { mounted = false }
  }, [projectId, projectFolder])

  const seen = new Set<string>()
  const groups = presetScopes.map(scope => ({
    scope,
    presets: libraries[scope].filter(preset => {
      if (seen.has(preset.id)) return false
      seen.add(preset.id)
      return true
    }),
  }))
  const hasPresets = seen.size > 0
  const selectedId = selected ?? settings.dashboard?.appliedPresetId
  const selectedScope = presetScopes.find(scope => libraries[scope].some(preset => preset.id === selectedId))
  const selectedPreset = selectedScope && libraries[selectedScope].find(preset => preset.id === selectedId)
  const saveTarget = saveScope ?? (studioAvailable ? 'studio' : project ? 'project' : 'browser')
  const location = (scope: PresetScope) => scope === 'studio' ? 'studio' : scope === 'project' ? project : undefined
  const canUpdate = canSave && !!selectedPreset && dashboardPresetHasChanges(selectedPreset, settings)
  const setPresets = (scope: PresetScope, presets: DashboardPreset[]) =>
    setLibraries(libraries => ({ ...libraries, [scope]: presets }))

  async function run(job: () => Promise<void>) {
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await job()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not access the preset library.')
    } finally {
      setBusy(false)
    }
  }

  function chooseAction(next: typeof action) {
    setError('')
    setStatus('')
    setAction(next)
  }

  async function save() {
    await run(async () => {
      const { preset, presets } = await saveDashboardPreset(name, settings, location(saveTarget))
      setPresets(saveTarget, presets)
      setSelected(preset.id)
      setName('')
      setAction(null)
      setStatus(`Saved “${preset.name}” in ${scopeLabels[saveTarget].toLowerCase()}.`)
    })
  }

  async function copyTo(scope: 'studio' | 'project') {
    const target = location(scope)
    if (!selectedPreset || !target) return
    await run(async () => {
      setPresets(scope, await copyDashboardPreset(selectedPreset, target))
      setSelected(selectedPreset.id)
      setAction(null)
      setStatus(`Saved “${selectedPreset.name}” in ${scopeLabels[scope].toLowerCase()}.`)
    })
  }

  async function apply() {
    if (!selectedPreset) return
    await run(async () => {
      await onApply(selectedPreset)
      setAction(null)
      setStatus(`Applied “${selectedPreset.name}” to this project.`)
    })
  }

  async function updateSelected() {
    if (!selectedPreset || !selectedScope || !canUpdate) return
    await run(async () => {
      setPresets(selectedScope, await updateDashboardPreset(
        selectedPreset.id, settings, location(selectedScope),
      ))
      setAction(null)
      setStatus(`Updated “${selectedPreset.name}”.`)
    })
  }

  async function remove() {
    if (!selectedPreset || !selectedScope) return
    await run(async () => {
      setPresets(selectedScope, await deleteDashboardPreset(
        selectedPreset.id, location(selectedScope),
      ))
      setSelected('')
      setAction(null)
      setStatus(`Deleted “${selectedPreset.name}” from ${scopeLabels[selectedScope].toLowerCase()}.`)
    })
  }

  return (
    <section className="ds-setup-presets" aria-labelledby={`${id}-preset-label`} aria-busy={busy}>
      <div className="ds-setup-preset-row">
        <div className="ds-setup-field">
          <label htmlFor={`${id}-preset`} id={`${id}-preset-label`}>Saved presets</label>
          <select id={`${id}-preset`} value={selectedPreset?.id ?? ''} onChange={e => {
            setSelected(e.target.value)
            chooseAction(null)
          }} disabled={busy || !hasPresets}>
            <option value="">{busy && !hasPresets ? 'Loading presets…' : hasPresets ? 'Choose a preset' : 'No saved presets'}</option>
            {groups.filter(group => group.presets.length > 0).map(({ scope, presets }) => (
              <optgroup key={scope} label={scopeLabels[scope]}>
                {presets.map(preset => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
        <button type="button" className="ds-btn ds-btn-secondary" onClick={apply} disabled={busy || savingSettings || !selectedPreset}>Apply preset</button>
        <button type="button" className="ds-btn ds-btn-secondary" onClick={() => chooseAction('update')}
          disabled={busy || !canUpdate}
          aria-expanded={action === 'update'}>Update preset</button>
        <button type="button" className="ds-btn ds-btn-secondary" onClick={() => chooseAction('delete')}
          disabled={busy || !selectedPreset} aria-expanded={action === 'delete'}>Delete preset</button>
        <button type="button" className="ds-btn ds-btn-secondary" onClick={() => chooseAction('save')}
          disabled={busy || !canSave} aria-expanded={action === 'save'}>Save as preset</button>
        {studioAvailable && selectedPreset && selectedScope !== 'studio' && <button type="button" className="ds-btn ds-btn-secondary"
          onClick={() => copyTo('studio')} disabled={busy || savingSettings}>Share with all projects</button>}
        {project && selectedScope === 'browser' && <button type="button" className="ds-btn ds-btn-secondary"
          onClick={() => copyTo('project')} disabled={busy || savingSettings}>Save to project</button>}
      </div>

      {action === 'save' && (
        <form className="ds-setup-preset-row" onSubmit={e => { e.preventDefault(); void save() }}>
          <div className="ds-setup-field">
            <label htmlFor={`${id}-name`}>Preset name</label>
            <input id={`${id}-name`} className="ds-setup-name-input" type="text" value={name}
              onChange={e => setName(e.target.value)} maxLength={DASHBOARD_NAME_LENGTH} disabled={busy} />
          </div>
          {(studioAvailable || project) && <div className="ds-setup-field">
            <label htmlFor={`${id}-scope`}>Save in</label>
            <select id={`${id}-scope`} value={saveTarget} disabled={busy}
              onChange={e => setSaveScope(presetScopes.find(scope => scope === e.target.value))}>
              {studioAvailable && <option value="studio">{scopeLabels.studio}</option>}
              {project && <option value="project">{scopeLabels.project}</option>}
              <option value="browser">{scopeLabels.browser}</option>
            </select>
          </div>}
          <button type="submit" className="ds-btn ds-btn-primary" disabled={busy || !canSave || !name.trim()}>Save preset</button>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={() => chooseAction(null)} disabled={busy}>Cancel preset action</button>
        </form>
      )}
      {action === 'update' && selectedPreset && (
        <div className="ds-setup-preset-row">
          <p>Save the current layout to “{selectedPreset.name}”?</p>
          <button type="button" className="ds-btn ds-btn-primary" onClick={updateSelected} disabled={busy || !canUpdate}>Update saved preset</button>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={() => chooseAction(null)} disabled={busy}>Cancel preset action</button>
        </div>
      )}
      {action === 'delete' && selectedPreset && selectedScope && (
        <div className="ds-setup-preset-row">
          <p>Delete “{selectedPreset.name}” from {scopeLabels[selectedScope].toLowerCase()}?</p>
          <button type="button" className="ds-btn ds-btn-danger" onClick={remove} disabled={busy}>Delete saved preset</button>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={() => chooseAction(null)} disabled={busy}>Cancel preset action</button>
        </div>
      )}
      {status && <p className="ds-setup-note" role="status">{status}</p>}
      {error && <p className="ds-setup-preset-error" role="alert">{error}</p>}
    </section>
  )
}
