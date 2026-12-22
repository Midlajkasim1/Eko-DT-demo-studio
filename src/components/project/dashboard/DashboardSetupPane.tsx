import { useEffect, useRef, useState } from 'react'
import { useConfirm } from '@/hooks/useConfirm'
import { DASHBOARD_KPIS, DASHBOARD_MODULES, DASHBOARD_WIDGETS, MAIN_PAGE, groupsOnSubpage, templateContent } from '@/lib/dashboard/catalog'
import { kpiDataSource, kpiInputKeys, type KpiDataSource } from '@/lib/dashboard/kpiDataSources'
import type { DashboardPreset, DashboardPresetProject } from '@/lib/dashboard/presets'
import {
  DASHBOARD_INPUTS, DASHBOARD_NAME_LENGTH, DASHBOARD_TEMPLATES, alarmCenterPlace, bindingKeys, dashboardDataMode, dashboardKpiGroups, dashboardModuleAvailable,
  dashboardModuleListed, dashboardPageChoices, defaultDashboardSetup, disabledDashboardItemParent,
  isDashboardPageLocked, moveAlarmCenter, offersHybrid, orderedItems, resolveDashboardSetup, extraReadingKeys, extraReadingLabel,
  type DashboardInputId, type DashboardMode, type DashboardSetup, type DashboardTemplate,
} from '@/lib/dashboard/setup'
import type { DashboardModuleId } from '@/lib/dashboard/contracts'
import { hospitalHvacEnabled } from '@/lib/hospitalHvac'
import { pluginModule } from '../../../modules/registry'
import type { ProjectApiSettings } from '@/types'
import { DashboardPresetLibrary } from './DashboardPresetLibrary'

interface DashboardSetupPaneProps {
  settings: ProjectApiSettings
  onChange: (setup: DashboardSetup | undefined) => void
}

type DashboardSearchResult = {
  id: string
  module: DashboardModuleId
  type: 'Page' | 'Subpage' | 'KPI' | 'Widget'
  name: string
  label: string
  location?: string
  terms?: string
}

function PositionButtons({ name, index, count, onMove }: {
  name: string
  index: number
  count: number
  onMove: (step: -1 | 1) => void
}) {
  return (
    <div className="ds-setup-positions">
      <button type="button" aria-label={`Move ${name} up`} title="Move up"
        disabled={index === 0} onClick={() => onMove(-1)}><i className="bx bx-chevron-up" aria-hidden="true" /></button>
      <button type="button" aria-label={`Move ${name} down`} title="Move down"
        disabled={index === count - 1} onClick={() => onMove(1)}><i className="bx bx-chevron-down" aria-hidden="true" /></button>
    </div>
  )
}

function LockButton({ name, locked, disabled, onClick }: {
  name: string
  locked: boolean
  disabled: boolean
  onClick: () => void
}) {
  const action = locked ? `Unlock ${name}` : `Lock ${name} as an add-on`
  return (
    <button type="button" className="ds-setup-lock" data-locked={locked} disabled={disabled}
      title={action} aria-label={action} onClick={onClick}>
      <i className={`bx ${locked ? 'bx-lock' : 'bx-lock-open'}`} aria-hidden="true" />
    </button>
  )
}

/** The Extra readings tab is hidden for now; true shows it again */
const SHOW_EXTRA_READINGS: boolean = false

export function DashboardSetupPane({ settings, presetProject, savingSettings, onChange, onApplyPreset, onMapKpi }: DashboardSetupPaneProps & {
  presetProject?: DashboardPresetProject
  savingSettings: boolean
  onApplyPreset: (preset: DashboardPreset) => Promise<void>
  onMapKpi: (opener: HTMLButtonElement, name: string, source: KpiDataSource, availability?: string) => void
}) {
  const [confirmDialog, askConfirm] = useConfirm()
  const setup = settings.dashboard
  const current = resolveDashboardSetup(settings)
  const [moduleId, setModuleId] = useState<DashboardModuleId>('energy')
  const [editing, setEditing] = useState<string | null>(null)
  const [section, setSection] = useState<'pages' | 'kpis' | 'widgets' | 'extras'>('pages')
  const [fullCatalog, setFullCatalog] = useState(false)
  const [query, setQuery] = useState('')
  const [jump, setJump] = useState<DashboardSearchResult | null>(null)
  // The KPIs and widgets of one subpage only (MAIN_PAGE: of the page itself); '' shows them all. Kept per page, across the two tabs.
  const [subFilter, setSubFilter] = useState({ module: '', subpage: '' })
  const jumpRow = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!jump) return
    jumpRow.current?.focus({ preventScroll: true })
    jumpRow.current?.scrollIntoView({ block: 'nearest' })
  }, [jump])
  const pageName = (id: string, label: string) => current?.pageNames[id] || label
  const kpiName = (id: string, label: string) => current?.kpiNames[id] || label
  // A template with its own Alarm Center shows it in one place: the Alarm Center page, or a subpage of its module
  const place = current ? alarmCenterPlace(setup) : undefined
  const plugin = pluginModule(current?.template)
  const pages = orderedItems(DASHBOARD_MODULES, current?.pageOrder, page => page.id)
    .filter(page => dashboardModuleListed(page.id, current?.template) && !(place === 'module' && page.id === 'alarm-center'))
  // A page of another template's plug-in may still be picked after the template changes
  const module = pages.find(page => page.id === moduleId) ?? pages[0]
  const noDemoData = pluginModule(current?.template)?.demoData === false
  const subpages = (page: typeof module) =>
    orderedItems(page.subpages, current?.pageOrder, sub => `${page.id}.${sub.id}`)
  const hospital = hospitalHvacEnabled({ apiSettings: settings })
  const start = current?.startSubpage ? `${current.startModule}.${current.startSubpage}` : current?.startModule
  const neutral = current?.template === 'neutral'
  const moduleEnabled = current?.modules.includes(module.id)
  const moduleLocked = isDashboardPageLocked(setup, module.id)
  const moduleAvailable = current && dashboardModuleAvailable(module.id, current)
  const pageChoices = neutral && setup ? dashboardPageChoices(settings, setup, true) : current
  const pageSelected = (id: DashboardModuleId) => pageChoices?.modules.includes(id) ?? false
  const moduleSelected = pageSelected(module.id)
  const kpiGroups = current ? dashboardKpiGroups(module.id, current, neutral || fullCatalog) : []
  const widgetGroups = templateContent(DASHBOARD_WIDGETS, module.id, current?.template, place)
  const shownSubpage = subFilter.module === module.id ? subFilter.subpage : ''
  const kpiCount = (subpage: string) => groupsOnSubpage(module, kpiGroups, group => group.cards, subpage, (group, cards) => ({ ...group, cards }))
    .reduce((n, group) => n + group.cards.length, 0)
  const widgetCount = (subpage: string) => groupsOnSubpage(module, widgetGroups, group => group.widgets, subpage, (group, widgets) => ({ ...group, widgets }))
    .reduce((n, group) => n + group.widgets.length, 0)
  const shownKpiGroups = groupsOnSubpage(module, kpiGroups, group => group.cards, shownSubpage, (group, cards) => ({ ...group, cards }))
  const shownWidgetGroups = groupsOnSubpage(module, widgetGroups, group => group.widgets, shownSubpage, (group, widgets) => ({ ...group, widgets }))
  const filterName = (subpage: string) => subpage === MAIN_PAGE ? `${pageName(module.id, module.label)}'s main page`
    : pageName(`${module.id}.${subpage}`, module.subpages.find(page => page.id === subpage)?.label ?? subpage)
  const widgetUnavailable = (widget: { excludeAdnoc?: boolean; adnocOnly?: boolean }) =>
    current?.adnoc ? widget.excludeAdnoc === true : widget.adnocOnly === true

  function inheritedOffReason(id: string) {
    const parent = pageChoices && disabledDashboardItemParent(id, pageChoices, setup?.kpis)
    if (!parent) return undefined
    if (parent === module.id) return `${pageName(parent, module.label)} is off.`
    const subpage = module.subpages.find(page => `${module.id}.${page.id}` === parent)
    if (subpage) return `${pageName(parent, subpage.label)} is ${isDashboardPageLocked(setup, parent) ? 'locked' : 'off'}.`
    const widget = widgetGroups.flatMap(group => group.widgets).find(widget => widget.id === parent)
    return widget ? `${kpiName(parent, widget.label)} is off.` : 'Its parent is off.'
  }

  const searchTerms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const searchResults = searchTerms.length ? pages.flatMap(page => {
    const name = pageName(page.id, page.label)
    const results: DashboardSearchResult[] = [{ id: page.id, module: page.id, type: 'Page', name, label: page.label }]
    for (const sub of subpages(page)) {
      const id = `${page.id}.${sub.id}`
      results.push({ id, module: page.id, type: 'Subpage', name: pageName(id, sub.label), label: sub.label, location: name })
    }
    for (const group of templateContent(DASHBOARD_KPIS, page.id, current?.template, place)) {
      for (const card of group.cards) {
        results.push({ id: card.id, module: page.id, type: 'KPI', name: kpiName(card.id, card.label), label: card.label, location: `${name} / ${group.label}` })
      }
    }
    for (const group of templateContent(DASHBOARD_WIDGETS, page.id, current?.template, place)) {
      for (const widget of group.widgets) {
        results.push({ id: widget.id, module: page.id, type: 'Widget', name: kpiName(widget.id, widget.label),
          label: widget.label, location: `${name} / ${group.label}`, terms: widget.availability })
      }
    }
    return results
  }).filter(result => {
    const text = `${result.name} ${result.label} ${result.type} ${result.location ?? ''} ${result.terms ?? ''}`.toLowerCase()
    return searchTerms.every(term => text.includes(term))
  }) : []

  function goTo(result: DashboardSearchResult) {
    setSubFilter({ module: '', subpage: '' })
    setModuleId(result.module)
    setSection(result.type === 'KPI' ? 'kpis' : result.type === 'Widget' ? 'widgets' : 'pages')
    if (result.type === 'KPI') setFullCatalog(true)
    setEditing(null)
    setQuery('')
    setJump(result)
  }

  function searchTarget(id: string) {
    return jump?.id === id ? { ref: jumpRow, tabIndex: -1, 'data-search-match': true } : {}
  }

  function change(next: DashboardSetup) {
    const resolved = resolveDashboardSetup({ ...settings, dashboard: next })
    if (next.startModule !== resolved?.startModule) delete next.startModule
    if (next.startSubpage !== resolved?.startSubpage) delete next.startSubpage
    onChange(next)
  }

  function togglePageLock(page: DashboardModuleId, subpage?: string) {
    if (!setup) return
    const id = subpage ? `${page}.${subpage}` : page
    const locked = new Set(Array.isArray(setup.lockedPages) ? setup.lockedPages : [])
    const unlock = locked.delete(id)
    if (!unlock) locked.add(id)
    const next = { ...setup, lockedPages: locked.size ? [...locked] : undefined }
    if (unlock) {
      if (subpage) next.subpages = { ...setup.subpages, [id]: true }
      else next.modules = { ...setup.modules, [page]: true }
    }
    setModuleId(page)
    change(next)
  }

  function resetNeutral() {
    setEditing(null)
    setQuery('')
    setJump(null)
    setModuleId('overview')
    setSection('pages')
    const next = defaultDashboardSetup('neutral')
    if (setup?.bindings) next.bindings = setup.bindings
    if (setup?.extras) next.extras = setup.extras
    change(next)
  }

  function move(field: 'pageOrder' | 'kpiOrder', ids: string[], index: number, step: -1 | 1) {
    if (!setup) return
    const next = [...ids]
    const other = index + step
    next[index] = ids[other]
    next[other] = ids[index]
    change({ ...setup, [field]: [...(setup[field] ?? []).filter(id => !ids.includes(id)), ...next] })
  }

  function rename(field: 'pageNames' | 'kpiNames', id: string, value: string) {
    if (!setup) return
    const names = { ...setup[field] }
    if (value) names[id] = value
    else delete names[id]
    change({ ...setup, [field]: names })
  }

  const nameEditor = (field: 'pageNames' | 'kpiNames', id: string, label: string) => (
    <input className="ds-setup-name-input" type="text" value={setup?.[field]?.[id] ?? ''}
      placeholder={label} aria-label={`Name for ${label}`} maxLength={DASHBOARD_NAME_LENGTH}
      onChange={e => rename(field, id, e.target.value)} />
  )

  const placeChoice = (name: string, id?: string) => place && setup && plugin && (
    <select id={id} aria-label={`Where ${name} is shown`} value={place} onChange={e => {
      const next = e.target.value === 'module' ? 'module' : 'menu'
      setModuleId(next === 'menu' ? 'alarm-center' : plugin.id)
      change(moveAlarmCenter(settings, setup, next))
    }}>
      <option value="menu">Its own menu item</option>
      <option value="module">Inside {pageName(plugin.id, plugin.label)}</option>
    </select>
  )

  function showSubpage(subpage: string) {
    setSubFilter({ module: module.id, subpage })
    setJump(null)
  }

  /* a subpage's name in the Subpages tab opens its own KPIs, or its widgets where it has no KPI */
  function openSubpage(subpage: string) {
    showSubpage(subpage)
    setSection(kpiCount(subpage) || !widgetCount(subpage) ? 'kpis' : 'widgets')
  }

  /* All, the page itself, then each subpage, with how many items each has in this tab */
  const subpageFilter = (kind: 'KPIs' | 'widgets', count: (subpage: string) => number) => module.subpages.length > 0 && (
    <div className="ds-setup-subfilter" role="group" aria-label={`Show the ${kind} of`}>
      <button type="button" aria-pressed={!shownSubpage} onClick={() => showSubpage('')}>All{' '}<span>{count('')}</span></button>
      {(count(MAIN_PAGE) > 0 || shownSubpage === MAIN_PAGE) && (
        <button type="button" aria-pressed={shownSubpage === MAIN_PAGE} onClick={() => showSubpage(MAIN_PAGE)}>Main page{' '}<span>{count(MAIN_PAGE)}</span></button>
      )}
      {subpages(module).filter(page => !(place === 'menu' && module.id === plugin?.id && page.id === plugin.alarmCenter)).map(page => (
        <button type="button" key={page.id} aria-pressed={shownSubpage === page.id} onClick={() => showSubpage(page.id)}>
          {pageName(`${module.id}.${page.id}`, page.label)}{' '}<span>{count(page.id)}</span>
        </button>
      ))}
    </div>
  )

  const editButton = (id: string, name: string) => (
    <button type="button" className="ds-setup-rename" aria-label={`Rename ${name}`} aria-expanded={editing === id}
      title="Rename" onClick={() => setEditing(editing === id ? null : id)}><i className="bx bx-edit-alt" aria-hidden="true" /></button>
  )

  return (
    <div className="ds-setup">
      <div className="ds-setup-fields">
        <div className="ds-setup-field">
          <div className="ds-setup-template-heading">
            <label htmlFor="ds-dashboard-template">Template</label>
            {current?.template === 'neutral' && (
              <button type="button" className="ds-setup-reset" onClick={() => askConfirm({
                title: 'Reset the dashboard to default?',
                message: 'The pages, KPIs and widgets go back to the default layout. Data mappings stay. Nothing is kept until you press Save Settings.',
                confirmLabel: 'Reset',
                onConfirm: resetNeutral,
              })}>Reset to default</button>
            )}
            {confirmDialog}
          </div>
          <select id="ds-dashboard-template" value={current?.template ?? ''} onChange={e => {
            const template = e.target.value as DashboardTemplate | ''
            if (template) {
              const base = current && setup ? setup : defaultDashboardSetup(template)
              const mode = !current && settings.dashboardDemo === true ? 'demo' : base.mode
              change({ ...base, appliedPresetId: undefined, template, mode: dashboardDataMode({ template, mode }) })
            }
            else onChange(undefined)
          }}>
            <option value="">Use existing project settings</option>
            {Object.entries(DASHBOARD_TEMPLATES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        {current && setup && <>
          <div className="ds-setup-field">
            <label htmlFor="ds-dashboard-mode">Data mode</label>
            <select id="ds-dashboard-mode" value={noDemoData ? current.mode : setup.mode} onChange={e =>
              change({ ...setup, mode: e.target.value as DashboardMode })}>
              <option value="live">Live</option>
              {!noDemoData && <option value="demo">Demo</option>}
              {offersHybrid(setup.template) && <option value="hybrid">Live + Demo</option>}
            </select>
          </div>
          <div className="ds-setup-field">
            <label htmlFor="ds-dashboard-start">Open first</label>
            <select id="ds-dashboard-start" value={start} onChange={e => {
              const [page, subpage] = e.target.value.split('.')
              change({ ...setup, startModule: page as DashboardModuleId, startSubpage: subpage })
            }}>
              {pages.filter(page => page.tool || current.modules.includes(page.id)).map(page => (
                <optgroup key={page.id} label={pageName(page.id, page.label)}>
                  <option value={page.id}>{pageName(page.id, page.label)}</option>
                  {subpages(page).filter(subpage => current.subpages.includes(`${page.id}.${subpage.id}`)).map(subpage => (
                    <option key={subpage.id} value={`${page.id}.${subpage.id}`}>{pageName(page.id, page.label)} / {pageName(`${page.id}.${subpage.id}`, subpage.label)}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
        </>}
      </div>

      <DashboardPresetLibrary settings={settings} project={presetProject} canSave={!!current} savingSettings={savingSettings} onApply={async preset => {
        await onApplyPreset(preset)
        setEditing(null)
        setQuery('')
        setJump(null)
      }} />

      {current && setup && (
        <div className="ds-setup-field ds-setup-search">
          <label htmlFor="ds-setup-search">Search pages, subpages, KPIs, and widgets</label>
          <input id="ds-setup-search" type="search" value={query} onChange={e => {
            setQuery(e.target.value)
            setJump(null)
          }} />
          {searchTerms.length > 0 && (
            <div className="ds-setup-search-results" role="region" aria-label="Dashboard search results">
              {searchResults.length ? searchResults.map(result => (
                <button type="button" key={result.id} onClick={() => goTo(result)}>
                  <span>{result.name}</span>
                  <small>{result.type}{result.location && ` · ${result.location}`}</small>
                </button>
              )) : <p role="status">No matching dashboard items.</p>}
            </div>
          )}
        </div>
      )}
      {current && setup && (
        <div className="ds-setup-editor">
          <div className="ds-setup-page-list" aria-label="Dashboard pages">
            <div className="ds-setup-list-title">
              <h3>Pages</h3>
              <span>{pages.filter(page => pageSelected(page.id)).length} of {pages.length} {neutral ? 'selected' : 'enabled'}</span>
            </div>
            {pages.map((page, index) => {
              const name = pageName(page.id, page.label)
              const locked = isDashboardPageLocked(setup, page.id)
              const available = neutral || dashboardModuleAvailable(page.id, current)
              return (
                <div key={page.id} className="ds-setup-page-row" {...searchTarget(page.id)} data-selected={page.id === module.id}>
                  <button type="button" className="ds-setup-page-name" aria-pressed={page.id === module.id} onClick={() => setModuleId(page.id)}>
                    {name}
                  </button>
                  <PositionButtons name={name} index={index} count={pages.length}
                    onMove={step => move('pageOrder', pages.map(item => item.id), index, step)} />
                  {page.tier !== 'core' && !page.tool && (
                    <LockButton name={name} locked={locked} disabled={!available} onClick={() => togglePageLock(page.id)} />
                  )}
                  <input
                    type="checkbox"
                    aria-label={`Show ${name} ${page.tool ? 'in sidebar' : 'page'}`}
                    checked={pageSelected(page.id)}
                    disabled={page.tier === 'core' || !available || locked}
                    onChange={e => {
                      setModuleId(page.id)
                      change({ ...setup, modules: { ...setup.modules, [page.id]: e.target.checked } })
                    }}
                  />
                </div>
              )
            })}
          </div>

          <div className="ds-setup-detail">
            <div className="ds-setup-detail-head">
              <h3>{pageName(module.id, module.label)}</h3>
              {editButton(module.id, pageName(module.id, module.label))}
              <span>{moduleLocked ? 'Locked add-on' : !moduleAvailable ? 'Medical Demo only' : module.tool ? (moduleEnabled ? 'Sidebar enabled' : 'Top bar only')
                : module.tier === 'core' ? 'Always shown' : moduleEnabled ? 'Enabled' : 'Hidden'}</span>
            </div>
            {editing === module.id && nameEditor('pageNames', module.id, module.label)}
            {module.id === 'alarm-center' && place === 'menu' && plugin ? <>
              <p className="ds-setup-note">{`${pageName(plugin.id, plugin.label)}'s own Alarm Center, as its own menu item. In Live it shows the project's alarm list.`}</p>
              <div className="ds-setup-field">
                <label htmlFor="ds-alarm-center-place">Shown as</label>
                {placeChoice(pageName(module.id, module.label), 'ds-alarm-center-place')}
              </div>
            </> : module.availability && <p className="ds-setup-note">{module.availability}</p>}
            {!moduleSelected && moduleAvailable && !module.tool && (
              <p className="ds-setup-note">{moduleLocked ? 'Unlock this page to restore its saved choices.' : 'Turn this page on to restore its saved choices.'}</p>
            )}
            <div className="ds-setup-sections" role="group" aria-label={`${module.label} settings`}>
              <button type="button" aria-pressed={section === 'pages'} onClick={() => setSection('pages')}>Subpages</button>
              <button type="button" aria-pressed={section === 'kpis'} onClick={() => setSection('kpis')}>KPIs</button>
              <button type="button" aria-pressed={section === 'widgets'} onClick={() => setSection('widgets')}>Widgets</button>
              {SHOW_EXTRA_READINGS && <button type="button" aria-pressed={section === 'extras'} onClick={() => setSection('extras')}>Extra readings</button>}
            </div>
            {section === 'widgets' && module.id === 'utilities' && <p className="ds-setup-note">
              Set widget names, visibility, and default order here. Use Customise on Water or Gas to arrange widgets and save the layout for your current role in Studio.
            </p>}
            {section === 'pages' ? (
              module.subpages.length ? (
                subpages(module).map((page, index, list) => {
                  const key = `${module.id}.${page.id}`
                  const availability = page.hospitalOnly && !hospital ? 'Requires the Eko Hospital FIN project'
                    : page.excludeAdnoc && current.adnoc ? 'Unavailable with the ADNOC profile' : ''
                  const locked = isDashboardPageLocked(setup, key)
                  const reason = availability || (locked ? 'Locked add-on' : '')
                  const editable = moduleSelected && (neutral || !availability)
                  const name = pageName(key, page.label)
                  const ownCentre = !!place && module.id === plugin?.id && page.id === plugin.alarmCenter
                  if (ownCentre && place === 'menu') return (
                    <div key={key} className="ds-setup-choice" {...searchTarget(key)}>
                      <span><button type="button" className="ds-setup-sub-open" title={`Show ${name}'s widgets`} onClick={() => {
                        setModuleId('alarm-center')
                        setSection('widgets')
                      }}>{name}</button><small>Its own page in the menu</small></span>
                      <PositionButtons name={name} index={index} count={list.length}
                        onMove={step => move('pageOrder', list.map(item => `${module.id}.${item.id}`), index, step)} />
                      {placeChoice(name)}
                    </div>
                  )
                  return (
                    <div key={key} className="ds-setup-choice" {...searchTarget(key)}>
                      {editing === key ? nameEditor('pageNames', key, page.label) :
                        <span><button type="button" className="ds-setup-sub-open" title={`Show ${name}'s KPIs and widgets`}
                          onClick={() => openSubpage(page.id)}>{name}</button>{reason && <small>{reason}</small>}</span>}
                      {editButton(key, name)}
                      <PositionButtons name={name} index={index} count={list.length}
                        onMove={step => move('pageOrder', list.map(item => `${module.id}.${item.id}`), index, step)} />
                      {ownCentre && placeChoice(name)}
                      <LockButton name={name} locked={locked} disabled={!editable} onClick={() => togglePageLock(module.id, page.id)} />
                      <input type="checkbox" aria-label={name} checked={pageChoices?.subpages.includes(key) ?? false}
                        disabled={!editable || locked} onChange={e =>
                          change({ ...setup, subpages: { ...setup.subpages, [key]: e.target.checked } })} />
                    </div>
                  )
                })
              ) : <p className="ds-setup-note">This page has no subpages.</p>
            ) : section === 'extras' ? (
              extraReadingKeys(settings).length ? <>
                <p className="ds-setup-note">Readings added in Data Mapping. Choose the page or subpage each one shows on.</p>
                {extraReadingKeys(settings).map(key => {
                  const extra = setup.extras?.[key]
                  const label = extraReadingLabel(key)
                  const save = (next?: { page: string; name?: string }) => {
                    const extras = { ...setup.extras }
                    if (next) extras[key] = next
                    else delete extras[key]
                    change({ ...setup, extras })
                  }
                  return (
                    <div key={key} className="ds-setup-choice">
                      {extra ? <input className="ds-setup-name-input" type="text" value={extra.name ?? ''} placeholder={label}
                        aria-label={`Name for ${label}`} maxLength={DASHBOARD_NAME_LENGTH}
                        onChange={e => save({ ...extra, name: e.target.value || undefined })} />
                        : <span>{label}<small>{key}</small></span>}
                      <select aria-label={`Page for ${label}`} value={extra?.page ?? ''}
                        onChange={e => save(e.target.value ? { ...extra, page: e.target.value } : undefined)}>
                        <option value="">Not shown</option>
                        {extra && ![...current.modules, ...current.subpages].some(id => id === extra.page) && <option value={extra.page}>A page that is off</option>}
                        {pages.filter(page => !page.tool && current.modules.includes(page.id)).map(page => (
                          <optgroup key={page.id} label={pageName(page.id, page.label)}>
                            <option value={page.id}>{pageName(page.id, page.label)}</option>
                            {subpages(page).filter(sub => current.subpages.includes(`${page.id}.${sub.id}`)).map(sub => (
                              <option key={sub.id} value={`${page.id}.${sub.id}`}>{pageName(page.id, page.label)} / {pageName(`${page.id}.${sub.id}`, sub.label)}</option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </div>
                  )
                })}
              </> : <p className="ds-setup-note">No extra reading yet. In Data Mapping, use Add your own key and choose its FIN point; it is then listed here.</p>
            ) : section === 'widgets' ? <>
              {widgetGroups.length > 0 && subpageFilter('widgets', widgetCount)}
              {shownWidgetGroups.length ? shownWidgetGroups.map(group => (
                <fieldset className="ds-setup-kpis" key={group.label}>
                  <legend>{group.label}</legend>
                  {orderedItems(group.widgets, current.kpiOrder, widget => widget.id).map((widget, _, list) => {
                    const name = kpiName(widget.id, widget.label)
                    const unavailable = widgetUnavailable(widget)
                    const off = inheritedOffReason(widget.id)
                    const availability = unavailable ? (widget.adnocOnly ? 'Requires the ADNOC profile.' : 'Unavailable with the ADNOC profile.') : widget.availability
                    const note = (moduleSelected && off) || availability
                    const movable = list.filter(item => !item.fixedPosition && (neutral || !widgetUnavailable(item)))
                    const position = movable.indexOf(widget)
                    return (
                      <div key={widget.id} className="ds-setup-choice" {...searchTarget(widget.id)}>
                        {editing === widget.id ? nameEditor('kpiNames', widget.id, widget.label) :
                          <span>{name}{note && <small>{note}</small>}</span>}
                        {(!unavailable || neutral) && <>
                          {editButton(widget.id, name)}
                          {position >= 0 && movable.length > 1 && <PositionButtons name={name} index={position} count={movable.length}
                            onMove={step => move('kpiOrder', movable.map(item => item.id), position, step)} />}
                          <input type="checkbox" aria-label={name} checked={!off && setup.kpis?.[widget.id] !== false} disabled={!!off} onChange={e =>
                            change({ ...setup, kpis: { ...setup.kpis, [widget.id]: e.target.checked } })} />
                        </>}
                      </div>
                    )
                  })}
                </fieldset>
              )) : <p className="ds-setup-note">{shownSubpage ? `${filterName(shownSubpage)} has no widgets.` : 'This page has no configurable widgets yet.'}</p>}
            </> : <>
              {!module.tool && !neutral && (
                <div className="ds-setup-preset-row ds-kpi-tools">
                  <button className="ds-btn ds-btn-secondary" type="button" aria-pressed={fullCatalog}
                    onClick={() => { setFullCatalog(!fullCatalog); setJump(null) }}>
                    {fullCatalog ? 'Show available KPIs' : 'Browse KPI catalog'}
                  </button>
                </div>
              )}
              {kpiGroups.length > 0 && subpageFilter('KPIs', kpiCount)}
              {shownKpiGroups.length ? (
                <>
                  {neutral && <p className="ds-setup-note">{DASHBOARD_TEMPLATES.neutral} lists every KPI for layout presets. Cards appear in compatible dashboards.</p>}
                  {shownKpiGroups.map(group => (
                    <fieldset key={group.label} className="ds-setup-kpis">
                      <legend>{group.label}</legend>
                      {orderedItems(group.cards, current.kpiOrder, card => card.id).map((card, index, list) => {
                        const name = kpiName(card.id, card.label)
                        const profiles = card.profiles ?? group.profiles
                        const demoOnly = card.mode === 'demo' || group.mode === 'demo' || profiles?.every(profile => profile === 'medicalDemo') === true
                        const source = kpiDataSource(card.id, module.id, demoOnly)
                        const inputs = [
                          ...kpiInputKeys(source, settings, 'live').map(key => settings.finLivePoints?.[key]),
                          ...kpiInputKeys(source, settings, 'history').map(key => settings.finEndpoints?.[key]),
                        ]
                        const mapped = inputs.filter(value => typeof value === 'string' && value.trim()).length
                        const connection = inputs.length ? `${mapped} of ${inputs.length} inputs saved` : 'Dashboard data source'
                        const selectable = card.supported || neutral
                        const availability = card.availability ?? (!card.supported ? group.availability : undefined)
                        const off = inheritedOffReason(card.id)
                        const enabled = card.optIn ? setup.kpis?.[card.id] === true : setup.kpis?.[card.id] !== false
                        return (
                          <div className="ds-setup-choice" key={card.id} {...searchTarget(card.id)}>
                            {editing === card.id ? nameEditor('kpiNames', card.id, card.label) :
                              <span>{name}<small>{(moduleSelected && off) || availability || connection}</small></span>}
                            <button className="ds-btn ds-btn-secondary ds-setup-map" type="button" aria-label={`Map inputs for ${name}`}
                              onClick={e => onMapKpi(e.currentTarget, name, source, !card.supported ? availability : undefined)}>Map inputs</button>
                            {selectable && <>
                              {editButton(card.id, name)}
                              <PositionButtons name={name} index={index} count={list.length}
                                onMove={step => move('kpiOrder', list.map(item => item.id), index, step)} />
                              <input type="checkbox" aria-label={name} checked={!off && enabled} disabled={!!off} onChange={e =>
                                change({ ...setup, kpis: { ...setup.kpis, [card.id]: e.target.checked } })} />
                            </>}
                          </div>
                        )
                      })}
                    </fieldset>
                  ))}
                </>
              ) : <p className="ds-setup-note">{shownSubpage ? `${filterName(shownSubpage)} has no KPIs.` : 'This page has no KPI cards.'}</p>}
            </>}
          </div>
        </div>
      )}
      {current && current.mode !== 'demo' && !current.hasLiveSource &&
        <p className="ds-setup-note">Select a FIN project in FIN Config to show live readings.</p>}
      {current?.mode === 'hybrid' &&
        <p className="ds-setup-note">Live readings show where FIN provides them. Other areas show demo data.</p>}
    </div>
  )
}

export function DashboardEnergyMappings({ settings, onChange, inputs }: DashboardSetupPaneProps & {
  inputs?: readonly DashboardInputId[]
}) {
  const setup = settings.dashboard
  if (!setup || !resolveDashboardSetup(settings)) return null
  return (
    <section>
      <h3 className="ds-section-title">Dashboard Energy inputs</h3>
      <div className="ds-setup-fields ds-energy-mappings">
        {(inputs ?? Object.keys(DASHBOARD_INPUTS) as DashboardInputId[]).map(id => {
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
