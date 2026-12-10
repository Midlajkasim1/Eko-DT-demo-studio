import { useEffect, useId, useState } from 'react'
import {
  dashboardPresetHasChanges, deleteDashboardPreset, listDashboardPresets, saveDashboardPreset, updateDashboardPreset,
  type DashboardPreset,
} from '@/lib/dashboard/presets'
import { DASHBOARD_NAME_LENGTH } from '@/lib/dashboard/setup'
import type { ProjectApiSettings } from '@/types'

interface DashboardPresetLibraryProps {
  settings: ProjectApiSettings
  canSave: boolean
  savingSettings: boolean
  onApply: (preset: DashboardPreset) => Promise<void>
}

export function DashboardPresetLibrary({ settings, canSave, savingSettings, onApply }: DashboardPresetLibraryProps) {
  const id = useId()
  const [presets, setPresets] = useState<DashboardPreset[]>([])
  const [selected, setSelected] = useState<string>()
  const [name, setName] = useState('')
  const [action, setAction] = useState<'save' | 'update' | 'delete' | null>(null)
  const [busy, setBusy] = useState(true)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let mounted = true
    listDashboardPresets().then(presets => {
      if (mounted) setPresets(presets)
    }).catch(() => {
      if (mounted) setError('Could not open the preset library.')
    }).finally(() => {
      if (mounted) setBusy(false)
    })
    return () => { mounted = false }
  }, [])

  const selectedPreset = presets.find(preset => preset.id === (selected ?? settings.dashboard?.appliedPresetId))
  const canUpdate = canSave && !!selectedPreset && dashboardPresetHasChanges(selectedPreset, settings)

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
      const { preset, presets } = await saveDashboardPreset(name, settings)
      setPresets(presets)
      setSelected(preset.id)
      setName('')
      setAction(null)
      setStatus(`Saved “${preset.name}”.`)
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
    if (!selectedPreset || !canUpdate) return
    await run(async () => {
      setPresets(await updateDashboardPreset(selectedPreset.id, settings))
      setAction(null)
      setStatus(`Updated “${selectedPreset.name}”.`)
    })
  }

  async function remove() {
    if (!selectedPreset) return
    await run(async () => {
      setPresets(await deleteDashboardPreset(selectedPreset.id))
      setSelected('')
      setAction(null)
      setStatus(`Deleted “${selectedPreset.name}” from the preset library.`)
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
          }} disabled={busy || !presets.length}>
            <option value="">{busy && !presets.length ? 'Loading presets…' : presets.length ? 'Choose a preset' : 'No saved presets'}</option>
            {presets.map(preset => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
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
      </div>

      {action === 'save' && (
        <form className="ds-setup-preset-row" onSubmit={e => { e.preventDefault(); void save() }}>
          <div className="ds-setup-field">
            <label htmlFor={`${id}-name`}>Preset name</label>
            <input id={`${id}-name`} className="ds-setup-name-input" type="text" value={name}
              onChange={e => setName(e.target.value)} maxLength={DASHBOARD_NAME_LENGTH} disabled={busy} />
          </div>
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
      {action === 'delete' && selectedPreset && (
        <div className="ds-setup-preset-row">
          <p>Delete “{selectedPreset.name}” from this browser’s preset library?</p>
          <button type="button" className="ds-btn ds-btn-danger" onClick={remove} disabled={busy}>Delete saved preset</button>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={() => chooseAction(null)} disabled={busy}>Cancel preset action</button>
        </div>
      )}
      {status && <p className="ds-setup-note" role="status">{status}</p>}
      {error && <p className="ds-setup-preset-error" role="alert">{error}</p>}
    </section>
  )
}
