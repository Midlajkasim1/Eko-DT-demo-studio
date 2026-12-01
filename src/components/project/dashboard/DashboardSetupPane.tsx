import {
  DASHBOARD_INPUTS, DASHBOARD_MODULES, bindingKeys, defaultDashboardSetup, resolveDashboardSetup,
  enabledDashboardModules, type DashboardSetup, type DashboardTemplate,
} from '@/lib/dashboard/setup'
import type { DashboardModuleId } from '@/lib/dashboard/contracts'
import type { ProjectApiSettings } from '@/types'

interface DashboardSetupPaneProps {
  settings: ProjectApiSettings
  onChange: (setup: DashboardSetup | undefined) => void
}

export function DashboardSetupPane({ settings, onChange }: DashboardSetupPaneProps) {
  const setup = settings.dashboard
  const preview = resolveDashboardSetup(settings)
  const inputs = DASHBOARD_MODULES
    .filter(module => preview?.modules.includes(module.id))
    .flatMap(module => module.inputs ?? [])
  const selectTemplate = (template: string) => {
    if (!template) {
      onChange(undefined)
      return
    }
    const next = { ...(preview ? setup : defaultDashboardSetup()), template: template as DashboardTemplate }
    if (next.startModule && !enabledDashboardModules(next).includes(next.startModule)) delete next.startModule
    onChange(next)
  }
  const toggle = (id: DashboardModuleId, enabled: boolean) => {
    const next = { ...setup, modules: { ...setup.modules, [id]: enabled } }
    if (!enabled && id === setup.startModule) delete next.startModule
    onChange(next)
  }

  return (
    <div className="ds-pane">
      <div className="ds-field">
        <label htmlFor="ds-dashboard-template">Template</label>
        <select id="ds-dashboard-template" value={preview?.template ?? ''} onChange={e => selectTemplate(e.target.value)}>
          <option value="">Use existing project settings</option>
          <option value="neutral">Neutral</option>
          <option value="medical">Medical</option>
        </select>
      </div>
      {preview && (
        <>
          <div className="ds-field">
            <label htmlFor="ds-dashboard-mode">Data mode</label>
            <select id="ds-dashboard-mode" value={setup.mode} onChange={e =>
              onChange({ ...setup, mode: e.target.value === 'demo' ? 'demo' : 'live' })}>
              <option value="live">Live</option>
              <option value="demo">Demo</option>
            </select>
          </div>

          <h3 className="ds-section-title">Pages</h3>
          {DASHBOARD_MODULES.map(module => (
            <div className="ds-field" key={module.id}>
              <label htmlFor={`ds-module-${module.id}`}>{module.label}</label>
              <input
                id={`ds-module-${module.id}`}
                type="checkbox"
                checked={preview.modules.includes(module.id)}
                disabled={module.tier === 'core'}
                onChange={e => toggle(module.id, e.target.checked)}
              />
            </div>
          ))}
          <div className="ds-field">
            <label htmlFor="ds-dashboard-start">Open first</label>
            <select id="ds-dashboard-start" value={preview.startModule} onChange={e =>
              onChange({ ...setup, startModule: e.target.value as DashboardModuleId })}>
              {DASHBOARD_MODULES.filter(module => preview.modules.includes(module.id)).map(module => (
                <option key={module.id} value={module.id}>{module.label}</option>
              ))}
            </select>
          </div>

          {inputs.length > 0 && (
            <>
              <h3 className="ds-section-title">Energy data bindings</h3>
              <p className="ds-hint">Choose a key from this project’s Data Mapping tab.</p>
              {inputs.map(id => {
                const input = DASHBOARD_INPUTS[id]
                const selected = setup.bindings?.[id] ?? ''
                const keys = bindingKeys(settings, input.mapping)
                return (
                  <div className="ds-field" key={id}>
                    <label htmlFor={`ds-binding-${id}`}>{input.label}</label>
                    <select id={`ds-binding-${id}`} value={selected} onChange={e => {
                      const bindings = { ...setup.bindings }
                      if (e.target.value) bindings[id] = e.target.value
                      else delete bindings[id]
                      onChange({ ...setup, bindings })
                    }}>
                      <option value="">Use default mapping</option>
                      {selected && !keys.includes(selected) && <option value={selected}>{selected} (missing)</option>}
                      {keys.map(key => <option key={key} value={key}>{key}</option>)}
                    </select>
                  </div>
                )
              })}
            </>
          )}

          <h3 className="ds-section-title">Preview</h3>
          <p className="ds-hint">
            {preview.mode === 'demo' ? 'Demo data' : preview.hasLiveSource ? 'Live source configured' : 'Live source unconfigured'}
          </p>
          <ol>
            {DASHBOARD_MODULES.filter(module => preview.modules.includes(module.id)).map(module => (
              <li key={module.id}>{module.label}{module.id === preview.startModule ? ' (opens first)' : ''}</li>
            ))}
          </ol>
        </>
      )}
    </div>
  )
}
