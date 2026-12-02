import { useState } from 'react'
import { DASHBOARD_KPIS, DASHBOARD_MODULES } from '@/lib/dashboard/catalog'
import {
  DASHBOARD_INPUTS, bindingKeys, defaultDashboardSetup, resolveDashboardSetup,
  type DashboardInputId, type DashboardSetup, type DashboardTemplate,
} from '@/lib/dashboard/setup'
import type { DashboardModuleId } from '@/lib/dashboard/contracts'
import { hospitalHvacEnabled } from '@/lib/hospitalHvac'
import type { ProjectApiSettings } from '@/types'

interface DashboardSetupPaneProps {
  settings: ProjectApiSettings
  onChange: (setup: DashboardSetup | undefined) => void
}

export function DashboardSetupPane({ settings, onChange }: DashboardSetupPaneProps) {
  const setup = settings.dashboard
  const current = resolveDashboardSetup(settings)
  const [moduleId, setModuleId] = useState<DashboardModuleId>('energy')
  const [section, setSection] = useState<'pages' | 'kpis'>('pages')
  const module = DASHBOARD_MODULES.find(page => page.id === moduleId) ?? DASHBOARD_MODULES[0]
  const hospital = hospitalHvacEnabled({ apiSettings: settings })
  const start = current?.startSubpage ? `${current.startModule}.${current.startSubpage}` : current?.startModule
  const moduleEnabled = current?.modules.includes(module.id)
  const kpiGroups = DASHBOARD_KPIS.filter(group => group.module === moduleId)

  function change(next: DashboardSetup) {
    const resolved = resolveDashboardSetup({ ...settings, dashboard: next })
    if (next.startModule !== resolved?.startModule) delete next.startModule
    if (next.startSubpage !== resolved?.startSubpage) delete next.startSubpage
    onChange(next)
  }

  return (
    <div className="ds-setup">
      <div className="ds-setup-fields">
        <div className="ds-setup-field">
          <label htmlFor="ds-dashboard-template">Template</label>
          <select id="ds-dashboard-template" value={current?.template ?? ''} onChange={e => {
            const template = e.target.value as DashboardTemplate | ''
            if (template) change({ ...(current && setup ? setup : defaultDashboardSetup()), template })
            else onChange(undefined)
          }}>
            <option value="">Use existing project settings</option>
            <option value="neutral">Neutral</option>
            <option value="medical">Medical</option>
          </select>
        </div>
        {current && setup && <>
          <div className="ds-setup-field">
            <label htmlFor="ds-dashboard-mode">Data mode</label>
            <select id="ds-dashboard-mode" value={setup.mode} onChange={e =>
              change({ ...setup, mode: e.target.value === 'demo' ? 'demo' : 'live' })}>
              <option value="live">Live</option>
              <option value="demo">Demo</option>
            </select>
          </div>
          <div className="ds-setup-field">
            <label htmlFor="ds-dashboard-start">Open first</label>
            <select id="ds-dashboard-start" value={start} onChange={e => {
              const [page, subpage] = e.target.value.split('.')
              change({ ...setup, startModule: page as DashboardModuleId, startSubpage: subpage })
            }}>
              {DASHBOARD_MODULES.filter(page => current.modules.includes(page.id) && (page.id !== 'exec' || setup.mode === 'demo' || page.id === current.startModule)).map(page => (
                <optgroup key={page.id} label={page.label}>
                  <option value={page.id}>{page.label}</option>
                  {page.subpages.filter(subpage => current.subpages.includes(`${page.id}.${subpage.id}`)).map(subpage => (
                    <option key={subpage.id} value={`${page.id}.${subpage.id}`}>{page.label} / {subpage.label}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
        </>}
      </div>

      {current && setup && (
        <div className="ds-setup-editor">
          <div className="ds-setup-page-list" aria-label="Dashboard pages">
            <div className="ds-setup-list-title">
              <h3>Pages</h3>
              <span>{current.modules.length} of {DASHBOARD_MODULES.length} enabled</span>
            </div>
            {DASHBOARD_MODULES.map(page => (
              <div key={page.id} className="ds-setup-page-row" data-selected={page.id === moduleId}>
                <button type="button" aria-pressed={page.id === moduleId} onClick={() => setModuleId(page.id)}>
                  {page.label}
                </button>
                <input
                  type="checkbox"
                  aria-label={`Show ${page.label} page`}
                  checked={current.modules.includes(page.id)}
                  disabled={page.tier === 'core'}
                  onChange={e => {
                    setModuleId(page.id)
                    change({ ...setup, modules: { ...setup.modules, [page.id]: e.target.checked } })
                  }}
                />
              </div>
            ))}
          </div>

          <div className="ds-setup-detail">
            <div className="ds-setup-detail-head">
              <h3>{module.label}</h3>
              <span>{module.tier === 'core' ? 'Always shown' : moduleEnabled ? 'Enabled' : 'Hidden'}</span>
            </div>
            {module.availability && <p className="ds-setup-note">{module.availability}</p>}
            <div className="ds-setup-sections" role="group" aria-label={`${module.label} settings`}>
              <button type="button" aria-pressed={section === 'pages'} onClick={() => setSection('pages')}>Subpages</button>
              <button type="button" aria-pressed={section === 'kpis'} onClick={() => setSection('kpis')}>KPIs</button>
            </div>
            {section === 'pages' ? (
              module.subpages.length ? (
                <>
                  {!moduleEnabled && <p className="ds-setup-note">Enable this page to show its selected subpages.</p>}
                  {module.subpages.map(page => {
                    const key = `${module.id}.${page.id}`
                    const unavailable = page.hospitalOnly && !hospital
                    return (
                      <label key={key} className="ds-setup-choice">
                        <span>{page.label}{unavailable && <small>Requires the Eko Hospital FIN project</small>}</span>
                        <input type="checkbox" checked={!unavailable && setup.subpages?.[key] !== false}
                          disabled={unavailable} onChange={e =>
                            change({ ...setup, subpages: { ...setup.subpages, [key]: e.target.checked } })} />
                      </label>
                    )
                  })}
                </>
              ) : <p className="ds-setup-note">This page has no subpages.</p>
            ) : (
              kpiGroups.length ? (
                <>
                  {!moduleEnabled && <p className="ds-setup-note">Enable this page to show its selected KPI cards.</p>}
                  {kpiGroups.map(group => (
                    <fieldset key={group.label} className="ds-setup-kpis">
                      <legend>{group.label}</legend>
                      {group.cards.map(card => (
                        <label className="ds-setup-choice" key={card.id}>
                          <span>{card.label}</span>
                          <input type="checkbox" checked={setup.kpis?.[card.id] !== false} onChange={e =>
                            change({ ...setup, kpis: { ...setup.kpis, [card.id]: e.target.checked } })} />
                        </label>
                      ))}
                    </fieldset>
                  ))}
                </>
              ) : <p className="ds-setup-note">This page has no KPI cards.</p>
            )}
          </div>
        </div>
      )}
      {current?.mode === 'live' && !current.hasLiveSource &&
        <p className="ds-setup-note">Select a FIN project in FIN Config to show live readings.</p>}
    </div>
  )
}

export function DashboardEnergyMappings({ settings, onChange }: DashboardSetupPaneProps) {
  const setup = settings.dashboard
  if (!setup || !resolveDashboardSetup(settings)) return null
  return (
    <section>
      <h3 className="ds-section-title">Dashboard Energy inputs</h3>
      <div className="ds-setup-fields ds-energy-mappings">
        {(Object.keys(DASHBOARD_INPUTS) as DashboardInputId[]).map(id => {
          const input = DASHBOARD_INPUTS[id]
          const selected = setup.bindings?.[id] ?? ''
          const keys = bindingKeys(settings, input.mapping)
          return (
            <div className="ds-setup-field" key={id}>
              <label htmlFor={`ds-binding-${id}`}>{input.label}</label>
              <select id={`ds-binding-${id}`} value={selected} onChange={e => {
                const bindings = { ...setup.bindings }
                if (e.target.value) bindings[id] = e.target.value
                else delete bindings[id]
                onChange({ ...setup, bindings })
              }}>
                <option value="">Default ({input.defaultKey})</option>
                {selected && !keys.includes(selected) && <option value={selected}>{selected} (missing)</option>}
                {keys.map(key => <option key={key} value={key}>{key}</option>)}
              </select>
            </div>
          )
        })}
      </div>
    </section>
  )
}
