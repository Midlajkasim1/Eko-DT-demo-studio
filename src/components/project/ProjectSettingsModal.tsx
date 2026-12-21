import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useProjectStore } from '@/store/useProjectStore'
import { useModelStore } from '@/store/useModelStore'
import { useFinStore } from '@/store/useFinStore'
import { FinProjectPicker } from '@/components/project/FinProjectPicker'
import { fetchFinResources, fetchMappingSchema, type FinResource, type MappingSchema } from '@/lib/finProjects'
import {
  KeyValueEditor,
  MappingSection,
  MeterProfileEditor,
  SeverityEditor,
  type EditorState,
} from '@/components/project/FinMappingEditors'
import { SeverityBandsWarning } from '@/components/project/SeverityBandsWarning'
import {
  DEFAULT_SITE_TIMEZONE,
  FIN_SETTINGS_VERSION,
  MAPPING_FIELDS,
  MAPPING_TITLES,
  applyMappingValues,
  basisProblem,
  boardKeyOptions,
  energyPerformanceBandsProblem,
  isStandardProject,
  metersProblem,
  powerBoardsProblem,
  severityBandsFromBackend,
  DEFAULT_CURRENCY,
  isTimeZone,
  mappingProblem,
  type MappingField,
} from '@/lib/finSettings'
import type { JsonObject } from '@/lib/mappingRows'
import { validateMappings, type ValidationResponse } from '@/lib/mappingValidation'
import { FinPointMapping } from '@/components/project/FinPointMapping'
import { DcEquipmentEditor } from '@/components/project/DcEquipment'
import { FinDocumentsEditor } from '@/components/project/FinDocumentsEditor'
import { PowerBoardsEditor } from '@/components/project/FinPowerBoards'
import { PointControlEditor } from '@/components/project/PointControlEditor'
import { PointApprovals } from '@/components/project/PointApprovals'
import { MetersEditor } from '@/components/project/FinMeters'
import { importMappingCsv, mappingCsv, pointListCsv, pointViews } from '@/lib/finMappingCatalog'
import type { ProjectApiSettings, ProjectNavigation } from '@/types'
import { SPEED_LEVELS, navigationSpeeds, speedLevel, withNavigationSpeed } from '@/lib/navigationSpeeds'
import { classifyModel, GROUP_ORDER, type LayerGroupId } from '@/lib/layerGroups'
import { readModelSystemsViews, SYSTEMS_VIEWS, type ModelSystemsViews, type SystemsViewId } from '@/lib/dashboard/systemsViews'
import { DashboardEnergyMappings, DashboardSetupPane } from './dashboard/DashboardSetupPane'
import { KpiProjectSources } from './dashboard/KpiProjectSources'
import { HeatmapPane } from './dashboard/HeatmapPane'
import { adnocDashboard, dashboardBindingProblem, dashboardSetupProblem, resolveDashboardSetup, mappingPages } from '@/lib/dashboard/setup'
import { applyDashboardPreset, type DashboardPreset } from '@/lib/dashboard/presets'
import { kpiInputKeys, type KpiDataSource } from '@/lib/dashboard/kpiDataSources'

interface ProjectSettingsModalProps {
  visible: boolean
  onClose: () => void
}

const DISCIPLINE_LABEL: Record<Exclude<LayerGroupId, 'spaces'>, string> = {
  arch: 'Architecture',
  elec: 'Electrical',
  int: 'Interior',
  mech: 'Mechanical',
  str: 'Structures',
  plumb: 'Plumbing',
  firefight: 'Fire fighting',
  firesafe: 'Fire safety',
  firealarm: 'Fire alarm',
  equip: 'Equipment',
  site: 'Site',
  land: 'Landscape',
  other: 'Other',
}
const DISCIPLINE_OPTIONS = GROUP_ORDER.filter((id): id is Exclude<LayerGroupId, 'spaces'> => id !== 'spaces')

function disciplineModels(
  projectModels: { modelId: string; originalFileName: string }[] | undefined,
  loaded: { modelId: string; originalFileName: string }[],
): { modelId: string; name: string }[] {
  const names = new Map<string, string>()
  for (const m of projectModels || []) {
    if (!m?.modelId) continue
    names.set(m.modelId, m.originalFileName || m.modelId)
  }
  for (const m of loaded) {
    if (!m?.modelId) continue
    if (m.originalFileName) names.set(m.modelId, m.originalFileName)
    else if (!names.has(m.modelId)) names.set(m.modelId, m.modelId)
  }
  return [...names.entries()]
    .map(([modelId, name]) => ({ modelId, name }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }))
}

function NavigationPane({ nav, onChange }: { nav: ProjectNavigation | undefined; onChange: (next: ProjectNavigation) => void }) {
  const current = nav ?? {}
  const value = navigationSpeeds(current).zoom
  const level = speedLevel(value)
  const percent = Math.round(value * 100)
  const tidy = (next: ProjectNavigation) => {
    if (next.adaptive !== false) delete next.adaptive
    onChange(next)
  }
  return (
    <div className="ds-setting-stack">
      <section className="ds-setting-panel">
        <label className="ds-setting-toggle">
          <span>
            <strong id="ds-adaptive-label">Adaptive navigation</strong>
            <span id="ds-adaptive-help" className="ds-setting-hint">Camera movement follows the surface under the cursor and takes smaller steps near the model. Turn it off to use the distance to the orbit point.</span>
          </span>
          <input type="checkbox" checked={current.adaptive !== false} aria-labelledby="ds-adaptive-label" aria-describedby="ds-adaptive-help"
            onChange={e => tidy({ ...current, adaptive: e.target.checked })} />
        </label>
      </section>
      <section className="ds-setting-panel" data-speed="zoom">
        <div className="ds-setting-heading">
          <label htmlFor="ds-movement-speed">Movement speed</label>
          <output htmlFor="ds-movement-speed" data-speed-value>{SPEED_LEVELS[level].label} ({percent}%)</output>
        </div>
        <p className="ds-setting-hint">Sets the speed for zoom, pan and orbit.</p>
        <input id="ds-movement-speed" className="ds-speed-range" type="range" min={0} max={SPEED_LEVELS.length - 1}
          step={1} value={level} aria-valuetext={`${SPEED_LEVELS[level].label}, ${percent}%`}
          onChange={e => tidy(withNavigationSpeed(current, 'zoom', SPEED_LEVELS[Number(e.target.value)].value))} />
        <div className="ds-speed-labels" aria-hidden="true">
          {SPEED_LEVELS.map(speed => <span key={speed.value}>{speed.label}</span>)}
        </div>
      </section>
    </div>
  )
}

function DisciplinePane({
  projectModels,
  loaded,
  chosen,
  systemsViews,
  onChange,
  onSystemsViewsChange,
}: {
  projectModels: { modelId: string; originalFileName: string }[] | undefined
  loaded: { modelId: string; originalFileName: string }[]
  chosen: Record<string, string> | undefined
  systemsViews: ModelSystemsViews | undefined
  onChange: (modelId: string, group: string) => void
  onSystemsViewsChange: (modelId: string, views: SystemsViewId[] | undefined) => void
}) {
  const [query, setQuery] = useState('')
  const rows = disciplineModels(projectModels, loaded)
  const q = query.trim().toLowerCase()
  const shown = q
    ? rows.filter(row => {
        const auto = classifyModel(row.name)
        const guess = DISCIPLINE_LABEL[auto.group as keyof typeof DISCIPLINE_LABEL] || ''
        const pick = DISCIPLINE_LABEL[chosen?.[row.modelId] as keyof typeof DISCIPLINE_LABEL] || ''
        return `${row.name} ${guess} ${pick}`.toLowerCase().includes(q)
      })
    : rows
  return (
    <div className="ds-pane">
      <h3 className="ds-section-title">Model disciplines</h3>
      <p className="ds-hint">
        Discipline controls Layers and the model tree. Open Systems views for a model to choose where it appears.
        Automatic uses each view's standard visibility rules.
      </p>
      {!rows.length ? (
        <p className="ds-hint">This project has no models yet.</p>
      ) : (
        <>
          <div className="ds-field">
            <label>Find a model</label>
            <input type="text" value={query} placeholder="Name or discipline" onChange={e => setQuery(e.target.value)} />
          </div>
          <div className="ds-list">
            {shown.map(row => {
              const auto = classifyModel(row.name)
              const guess = auto.known
                ? (DISCIPLINE_LABEL[auto.group as keyof typeof DISCIPLINE_LABEL] || auto.group)
                : 'no discipline'
              const stored = chosen?.[row.modelId]
              const value = stored && stored in DISCIPLINE_LABEL ? stored : ''
              const file = row.name.split(/[/\\]/).pop() || row.name
              const views = systemsViews && Object.prototype.hasOwnProperty.call(systemsViews, row.modelId) ? systemsViews[row.modelId] : undefined
              const viewsStatus = views === undefined ? 'Automatic' : views.length ? `${views.length} selected` : 'None selected'
              return (
                <div className="ds-model-row" key={row.modelId}>
                  <div className="ds-model-name">
                    <div title={row.name}>{file}</div>
                    <div className="ds-model-guess">File name reads as {guess}</div>
                  </div>
                  <div className="ds-model-controls">
                    <select className="ds-model-pick" value={value} onChange={e => onChange(row.modelId, e.target.value)} aria-label={`Discipline for ${file}`}>
                      <option value="">Automatic</option>
                      {DISCIPLINE_OPTIONS.map(id => (
                        <option key={id} value={id}>{DISCIPLINE_LABEL[id]}</option>
                      ))}
                    </select>
                    {(value || auto.group !== 'spaces') && (
                      <details className="ds-model-views">
                        <summary aria-label={`Systems views for ${file}, ${viewsStatus}`}>
                          Systems views <span>· {viewsStatus}</span>
                        </summary>
                        <div className="ds-model-view-options" role="group" aria-label={`Views for ${file}`}>
                          {SYSTEMS_VIEWS.map(({ id, label }) => (
                            <label key={id}>
                              <input
                                type="checkbox"
                                checked={views?.includes(id) ?? false}
                                onChange={e => {
                                  const selected = views ?? []
                                  onSystemsViewsChange(row.modelId, e.target.checked ? [...selected, id] : selected.filter(view => view !== id))
                                }}
                              />
                              {label}
                            </label>
                          ))}
                          {views && (
                            <button type="button" className="ds-model-views-reset" onClick={() => onSystemsViewsChange(row.modelId, undefined)}>
                              Use Automatic
                            </button>
                          )}
                        </div>
                      </details>
                    )}
                  </div>
                </div>
              )
            })}
            {q && !shown.length && <p className="ds-hint">No model matches.</p>}
          </div>
        </>
      )}
    </div>
  )
}

// Connection values the modal starts from. A project that never set them is not given them on save.
const CONNECTION_DEFAULTS = {
  finBaseUrl: 'https://localhost',
  finProjectName: '',
  finInterval: 5000,
  weatherApiKey: '',
  weatherLat: 24.469,
  weatherLon: 54.358,
}

type MappingStates = Record<MappingField, EditorState>

/** An empty field is "not set", never 0 */
const numberOrUndefined = (text: string): number | undefined => (text.trim() === '' ? undefined : Number(text))

const mappingStatesFrom = (s: ProjectApiSettings): MappingStates =>
  Object.fromEntries(MAPPING_FIELDS.map(f => [f, { value: s[f] as JsonObject | undefined }])) as MappingStates

// What each Data Mapping block controls. No other site's values are offered here: a project's
// mapping is only what the user enters for it.
const MAPPING_TEXT: Record<MappingField, { title: string; hint: string; unsetLabel?: string; unsetText?: string }> = {
  finLivePoints: { title: 'Live readings', hint: 'Choose the FIN point for each dashboard reading.' },
  finEndpoints: { title: 'Chart history', hint: 'Choose a history point for each chart. Hourly water usage takes priority when a cumulative water meter is also mapped.' },
  finSeverityBands: { title: 'Alarm severity', hint: 'Set FIN priority thresholds for critical, warning and informational alarms.' },
  finMeterProfile: {
    title: 'Automatic detection',
    hint: 'How meters and their readings are recognised by name. FIN equipment tagged elecMeter is always recognised.',
    unsetLabel: 'Using defaults',
    unsetText: 'Equipment whose name starts with PMU is recognised as a meter, and common reading names are matched. Set this only if your site uses other names.',
  },
  finEquipmentClasses: {
    title: 'Equipment classes',
    hint: 'Which FIN tags Eko-Chat counts as a system, and which tag sets the type when an item has several.',
    unsetText: 'Equipment types come from FIN tags automatically. Eko-Chat counts every item as a system until system_tags is set.',
  },
}
const MAPPING_SECTIONS: MappingField[] = ['finLivePoints', 'finEndpoints', 'finSeverityBands']

export function ProjectSettingsModal({ visible, onClose }: ProjectSettingsModalProps) {
  const currentProject = useProjectStore(s => s.currentProject)
  const folderHandle = useProjectStore(s => s.folderHandle)

  const [activeTab, setActiveTab] = useState<'setup'|'fin'|'data'|'docs'|'control'|'heat'|'models'|'navigation'>('setup')
  const [navDraft, setNavDraft] = useState<ProjectNavigation | undefined>(undefined)
  const loadedModels = useModelStore(s => s.models)
  const [heatFloors, setHeatFloors] = useState<{ id: string; name: string }[]>([])
  const [heatStoreys, setHeatStoreys] = useState<string[]>([])
  
  const [settings, setSettings] = useState<ProjectApiSettings>(CONNECTION_DEFAULTS)
  const [saving, setSaving] = useState(false)
  // What each Data Mapping editor last reported (undefined value = not set). `revs` remounts an
  // editor when its content is replaced from outside: opening a project, a preset or Clear.
  const [mappings, setMappings] = useState<MappingStates>(() => mappingStatesFrom({}))
  const [kpiMapping, setKpiMapping] = useState<{ name: string; source: KpiDataSource; availability?: string } | null>(null)
  const settingsBody = useRef<HTMLDivElement>(null)
  const kpiMappingTitle = useRef<HTMLHeadingElement>(null)
  const kpiReturn = useRef<{ opener: HTMLButtonElement; scrollTop: number } | null>(null)
  // remounts the Power boards editor when its content is replaced (opening a project, Clear)
  const [boardsRev, setBoardsRev] = useState(0)
  const [dcRev, setDcRev] = useState(0)
  const [metersRev, setMetersRev] = useState(0)
  const [docsRev, setDocsRev] = useState(0)
  const [docsError, setDocsError] = useState<string | null>(null)
  // Mount the editor only after this open has copied the saved catalog, so an empty first mount cannot clear it.
  const [docsLoadedFor, setDocsLoadedFor] = useState<string | null>(null)
  const [revs, setRevs] = useState<Record<MappingField, number>>(
    () => Object.fromEntries(MAPPING_FIELDS.map(f => [f, 0])) as Record<MappingField, number>
  )
  const [saveError, setSaveError] = useState<string | null>(null)
  // The latest Validate Mapping answer for the open project. Never saved, never edits the mappings.
  const [validation, setValidation] = useState<ValidationResponse | null>(null)
  const [validating, setValidating] = useState(false)
  const [validateError, setValidateError] = useState<string | null>(null)
  const [csvNotice, setCsvNotice] = useState<string | null>(null)
  const csvInput = useRef<HTMLInputElement>(null)
  const finConnected = useFinStore(s => s.isConnected)
  const finStatus = useFinStore(s => s.status)
  const openProjectId = useRef<string | undefined>(undefined)
  useEffect(() => { openProjectId.current = currentProject?.projectId }, [currentProject?.projectId])

  // The points of the FIN project selected in FIN Config, read from that project (not from the
  // session's). Keyed by the project they were loaded for, so a late answer for a previously
  // selected project, or for another Eko-DT project, is dropped and never shown.
  const selectedFinProject = settings.finProjectName || ''
  const [resources, setResources] = useState<
    { project: string; state: 'ready' | 'error'; items: FinResource[]; truncated?: boolean; message?: string } | null
  >(null)
  useEffect(() => {
    if (!visible || !finConnected || !selectedFinProject) return
    let cancelled = false
    const project = selectedFinProject
    // typing an identifier by hand must not query FIN for every keystroke
    const timer = setTimeout(() => {
      fetchFinResources(project).then(
        r => { if (!cancelled) setResources({ project, state: 'ready', items: r.resources, truncated: r.truncated }) },
        (e: unknown) => { if (!cancelled) setResources({ project, state: 'error', items: [], message: e instanceof Error ? e.message : 'Unknown error' }) }
      )
    }, 300)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [visible, finConnected, selectedFinProject, currentProject?.projectId])

  // The keys each block can have, offered as blank rows in a block this project has not set.
  // Names only: no value from config.json or from any other project reaches the editor.
  // Also says whether the session verified this project as config.json's site, so it is re-read
  // whenever the open project or the FIN session changes. schemaLoaded: the backend answered.
  const [schema, setSchema] = useState<MappingSchema>({})
  const [schemaLoaded, setSchemaLoaded] = useState(false)
  useEffect(() => {
    if (!visible) return
    let cancelled = false
    fetchMappingSchema().then(
      s => { if (!cancelled) { setSchema(s); setSchemaLoaded(true) } },
      () => { if (!cancelled) { setSchema({}); setSchemaLoaded(false) } },   // rows can still be added by hand
    )
    return () => { cancelled = true }
  }, [visible, currentProject?.projectId, finConnected, finStatus?.project_id, finStatus?.project_name])

  useEffect(() => {
    if (!visible || activeTab !== 'heat') return
    const read = () => {
      const host = (window as { EKO_HOST_ENGINE?: { listLevels?: () => { id: string; name: string }[]; listStoreys?: () => string[] } }).EKO_HOST_ENGINE
      const list = host?.listLevels?.()
      const next = Array.isArray(list) ? list : []
      setHeatFloors(prev => (
        prev.length === next.length && prev.every((f, i) => f.id === next[i]?.id && f.name === next[i]?.name) ? prev : next
      ))
      const names = host?.listStoreys?.()
      const storeys = Array.isArray(names) ? names : []
      setHeatStoreys(prev => (
        prev.length === storeys.length && prev.every((n, i) => n === storeys[i]) ? prev : storeys
      ))
    }
    read()
    const id = window.setInterval(read, 1000)
    return () => window.clearInterval(id)
  }, [visible, activeTab])

  useEffect(() => {
    kpiReturn.current = null
    if (!(visible && currentProject)) {
      setDocsLoadedFor(null)
      return
    }
    const savedSettings = currentProject.apiSettings || {}
    setKpiMapping(null)
    setMappings(mappingStatesFrom(savedSettings))
    setRevs(prev => Object.fromEntries(MAPPING_FIELDS.map(f => [f, prev[f] + 1])) as typeof prev)
    setBoardsRev(r => r + 1)
    setMetersRev(r => r + 1)
    setDocsRev(r => r + 1)
    setDocsError(null)
    setDocsLoadedFor(currentProject.projectId)
    setSaveError(null)
    setValidation(null)
    setValidateError(null)
    const mergedSettings = { ...savedSettings }

    // FIN never returns a project name. The one name that is known to work is the one this
    // project was just connected with, so offer it, but only into an empty field of the project
    // that made the connection. It is saved with Save Settings like any other edit.
    const fin = useFinStore.getState()
    const connectedName = fin.status?.project_name
    if (
      currentProject.isFinProject && !savedSettings.finProjectName && connectedName &&
      fin.isConnected && fin.status?.project_validated === true &&
      fin.status.project_source === 'request' && fin.status.project_id === currentProject.projectId
    ) {
      mergedSettings.finProjectName = connectedName
    }
    
    // Start from this project's own settings. Carrying the previous project's state
    // over (the modal stays mounted) would leak its mappings into this one on save.
    const { modelSystemsViews, modelsInBothSystemsViews, ...projectSettings } = mergedSettings
    const views = readModelSystemsViews(modelSystemsViews, modelsInBothSystemsViews)
    setSettings({ ...CONNECTION_DEFAULTS, ...projectSettings, modelSystemsViews: Object.keys(views).length ? views : undefined })
    setNavDraft(currentProject.navigation)
    // Re-read on open or project switch only; other changes to the project (a new thumbnail)
    // must not wipe edits in progress
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, currentProject?.projectId])

  useLayoutEffect(() => {
    if (!visible || !settingsBody.current) return
    if (activeTab === 'data' && kpiMapping) {
      settingsBody.current.scrollTop = 0
      kpiMappingTitle.current?.focus({ preventScroll: true })
    } else if (activeTab === 'setup' && kpiReturn.current) {
      const { opener, scrollTop } = kpiReturn.current
      kpiReturn.current = null
      if (opener.isConnected) {
        settingsBody.current.scrollTop = scrollTop
        opener.focus({ preventScroll: true })
      }
    } else {
      settingsBody.current.scrollTop = 0
    }
  }, [activeTab, kpiMapping, visible])

  if (!visible || !currentProject) return null

  const dashboardSetup = resolveDashboardSetup(settings)
  const pagesOn = mappingPages(settings)
  /* a section that only the Energy pages read: left out where they are off, unless the project has set it */
  const energyOn = !pagesOn || pagesOn.has('energy')
  const useStandardMappingKeys = isStandardProject(currentProject.projectId, settings.finProjectName, schema)

  // Power boards name Data Mapping keys the backend serves this project (as edited now)
  /* The boards' problem against a mapping-schema answer (loaded: the backend answered), said so the
     user can act on it: config.json's keys count only when the backend verified this project */
  const boardsCheck = (sch: MappingSchema, loaded: boolean): string | null => {
    const keys = boardKeyOptions(currentProject.projectId, settings.finProjectName,
      { live: mappings.finLivePoints.value, history: mappings.finEndpoints.value }, sch)
    const prefix = !keys.standard && typeof mappings.finMeterProfile.value?.prefix === 'string' ? mappings.finMeterProfile.value.prefix : undefined
    const problem = powerBoardsProblem(settings.finPowerBoards, keys, prefix, settings.finMeters)
    if (!problem) return null
    if (!loaded) return `${problem} The Eko-DT backend could not be reached to check which mapping keys it serves this project, so only this project's own Data Mapping keys are accepted.`
    if (keys.unverifiedStandard) return `${problem} config.json's standard keys are accepted only once the backend has verified ${sch.standardProfile}'s records on the FIN server it is signed in to: connect to FIN with this project open, then save again.`
    return problem
  }
  const boardsError = boardsCheck(schema, schemaLoaded)
  const metersError = metersProblem(settings.finMeters)
  // isFin only decides FIN-specific side effects below; every settings tab is for every project
  const isFin = !!currentProject.isFinProject
  // Validation reads the FIN project the backend session serves. A project picked here but not
  // saved yet is not that project, so it would be checked against the wrong one.
  const validateBlocked = (finStatus?.project_name ?? '') !== selectedFinProject

  const setMapping = (field: MappingField, state: EditorState) => {
    const problem = state.value ? mappingProblem(field, state.value) : null
    setMappings(prev => ({ ...prev, [field]: { value: state.value, error: state.error ?? problem ?? undefined } }))
    // An edited block no longer matches what was checked
    setValidation(prev => {
      if (!prev?.blocks[field]) return prev
      const blocks = { ...prev.blocks }
      delete blocks[field]
      return { ...prev, blocks }
    })
  }

  const handleValidate = async () => {
    const projectId = currentProject.projectId
    setValidating(true)
    setValidateError(null)
    try {
      // Make sure the backend session is on this project before asking it to check anything
      await useFinStore.getState().syncProjectSettings()
      const result = await validateMappings(
        projectId,
        Object.fromEntries(MAPPING_FIELDS.map(f => [f, mappings[f].error ? undefined : mappings[f].value]))
      )
      // The user may have switched project while FIN was answering
      if (openProjectId.current === projectId && result.project_id === projectId) setValidation(result)
    } catch (e) {
      if (openProjectId.current === projectId) setValidateError(e instanceof Error ? e.message : 'Validation failed.')
    } finally {
      setValidating(false)
    }
  }
  // A preset or Clear replaces the editor's content, so it is remounted to show it
  const loadMapping = (field: MappingField, value: JsonObject | undefined) => {
    setMapping(field, { value })
    setRevs(prev => ({ ...prev, [field]: prev[field] + 1 }))
  }

  const finPoints = resources?.state === 'ready' && resources.project === selectedFinProject ? resources.items : undefined
  const mappingSettings = { ...settings, finLivePoints: mappings.finLivePoints.value as ProjectApiSettings['finLivePoints'],
    finEndpoints: mappings.finEndpoints.value as ProjectApiSettings['finEndpoints'] }
  const csvName = (what: string) => `${(selectedFinProject || currentProject.name || 'project').replace(/[^\w-]+/g, '_')}-${what}.csv`
  const saveCsv = (name: string, text: string) => {
    const url = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const downloadMappingCsv = () => saveCsv(csvName('fin-mapping'), mappingCsv(mappings.finLivePoints.value, mappings.finEndpoints.value,
    pointViews(finPoints), useStandardMappingKeys ? { live: schema.finLivePoints ?? [], history: schema.finEndpoints ?? [] } : {}, pagesOn))
  const downloadPointsCsv = () => saveCsv(csvName('fin-points'), pointListCsv(pointViews(finPoints)))
  const importCsv = async (file: File) => {
    const r = importMappingCsv(await file.text(), pointViews(finPoints))
    if (r.error) { setCsvNotice(`Not imported: ${r.error}`); return }
    if (Object.keys(r.live).length) loadMapping('finLivePoints', { ...(mappings.finLivePoints.value ?? {}), ...r.live })
    if (Object.keys(r.history).length) loadMapping('finEndpoints', { ...(mappings.finEndpoints.value ?? {}), ...r.history })
    const missing = r.unresolved.length
      ? ` Not found by name${finPoints ? '' : ' (the FIN point list is not loaded)'}: ${r.unresolved.join('; ')}.`
      : ''
    setCsvNotice(`${r.applied} ${r.applied === 1 ? 'mapping' : 'mappings'} imported from ${file.name}.${missing} Save Settings to keep them.`)
  }

  const showAllMappings = () => {
    setKpiMapping(null)
    setActiveTab('data')
  }

  const showDashboardSetup = () => {
    setKpiMapping(null)
    setActiveTab('setup')
  }

  const saveWith = async (write: () => Promise<void>) => {
    if (saving) return
    setSaving(true)
    try {
      await write()
    } finally {
      setSaving(false)
    }
  }

  const handleApplyPreset = (preset: DashboardPreset) => saveWith(async () => {
    const open = useProjectStore.getState()
    if (!folderHandle || open.folderHandle !== folderHandle || open.currentProject?.projectId !== currentProject.projectId) {
      throw new Error('Open the project folder to apply a preset.')
    }
    const saved = open.currentProject.apiSettings ?? {}
    const next = { ...saved, dashboard: applyDashboardPreset(preset, saved) }
    const problem = dashboardSetupProblem(next)
    if (problem) throw new Error(problem)

    try {
      await open.saveApiSettings(next)
    } finally {
      // The project file may be saved even if its standalone FIN config copy failed.
      if (useProjectStore.getState().currentProject?.apiSettings === next) {
        setSettings(draft => ({ ...draft, dashboard: applyDashboardPreset(preset, draft) }))
        await useFinStore.getState().syncProjectSettings()
      }
    }
  })

  const handleSave = () => saveWith(async () => {
    if (!folderHandle) {
      setSaveError('Not saved: this project has no folder open.')
      return
    }
    // Nothing malformed is written; say which sections need fixing
    const invalid = MAPPING_FIELDS.filter(f => mappings[f].error)
    if (invalid.length) {
      showAllMappings()
      setSaveError(`Not saved. Fix ${invalid.map(f => MAPPING_TITLES[f]).join(', ')}.`)
      return
    }
    if (settings.siteTimezone && !isTimeZone(settings.siteTimezone)) {
      setActiveTab('fin')
      setSaveError(`Not saved. "${settings.siteTimezone}" is not a timezone name (e.g. Asia/Dubai).`)
      return
    }
    if (settings.finPowerBoards?.length) {
      // Checked against the backend's answer now, once it serves this project (not a stale one)
      if (useFinStore.getState().isConnected) await useFinStore.getState().syncProjectSettings()
      let fresh: MappingSchema = {}, loaded = true
      try { fresh = await fetchMappingSchema() } catch { loaded = false }
      setSchema(fresh); setSchemaLoaded(loaded)
      const problem = boardsCheck(fresh, loaded)
      if (problem) {
        showAllMappings()
        setSaveError(`Not saved. ${problem}`)
        return
      }
    }
    const meterProblem = metersProblem(settings.finMeters)
    if (meterProblem) {
      showAllMappings()
      setSaveError(`Not saved. ${meterProblem}`)
      return
    }
    const bandError = energyPerformanceBandsProblem(settings.energyPerformanceBands)
    if (bandError) {
      showAllMappings()
      setSaveError(bandError)
      return
    }
    if (docsError) {
      setActiveTab('docs')
      setSaveError(`Not saved. ${docsError}`)
      return
    }
    const basisError = basisProblem(settings)
    if (basisError) {
      setActiveTab('fin')
      setSaveError(`Not saved. ${basisError}`)
      return
    }
    const validSettings = applyMappingValues(
      { ...settings, schemaVersion: FIN_SETTINGS_VERSION },
      Object.fromEntries(MAPPING_FIELDS.map(f => [f, mappings[f].value]))
    )
    const setupError = validSettings.dashboard === currentProject.apiSettings?.dashboard &&
      validSettings.dashboard?.version !== 1 ? null : dashboardSetupProblem(validSettings)
    if (setupError) {
      setActiveTab('setup')
      setSaveError(setupError)
      return
    }
    const bindingError = dashboardBindingProblem(validSettings)
    if (bindingError) {
      showAllMappings()
      setSaveError(bindingError)
      return
    }
    if (!isFin) {
      // Opening and saving must not stamp a normal project with the defaults the modal starts from
      const saved = (currentProject.apiSettings || {}) as Record<string, unknown>
      const out = validSettings as Record<string, unknown>
      for (const [key, def] of Object.entries(CONNECTION_DEFAULTS)) {
        if (!(key in saved) && out[key] === def) delete out[key]
      }
    }
    setSaveError(null)
    const open = useProjectStore.getState()
    if (open.currentProject?.projectId !== currentProject.projectId || open.folderHandle !== folderHandle) return
    const projectId = currentProject.projectId
    try {
      await useProjectStore.getState().saveApiSettings(validSettings, navDraft && Object.keys(navDraft).length ? navDraft : null)
    } catch (e) {
      // Shown only while this project is open; the modal stays open so nothing typed is lost.
      // project.json may already hold the save (only the api-config.json copy failed): then the
      // open project uses it, and the backend must follow it too.
      const message = e instanceof Error ? e.message : String(e)
      const inProjectJson = useProjectStore.getState().currentProject?.apiSettings === validSettings
      if (openProjectId.current === projectId) {
        setSaveError(inProjectJson ? message : `Not saved. ${message}`)
        if (inProjectJson) await useFinStore.getState().syncProjectSettings()
      }
      return
    }
    // Saved. The backend session now serves what was saved (not the form), before the dashboard
    // asks it for data. Not mounting FinLoginPanel must not leave the previous mapping running.
    if (openProjectId.current === projectId) await useFinStore.getState().syncProjectSettings()
    if (openProjectId.current === projectId) onClose()
  })

  const update = (field: keyof ProjectApiSettings, value: any) => {
    setSettings(prev => ({ ...prev, [field]: value }))
  }
  const energyPerformanceBands = {
    value: settings.energyPerformanceBands,
    onChange: (bands: number[]) => update('energyPerformanceBands', bands),
  }

  const setModelDiscipline = (modelId: string, group: string) => {
    setSettings(prev => {
      const next = { ...(prev.modelDisciplines || {}) }
      if (group) next[modelId] = group
      else delete next[modelId]
      return { ...prev, modelDisciplines: Object.keys(next).length ? next : undefined }
    })
  }

  const setSystemsViews = (modelId: string, views: SystemsViewId[] | undefined) => {
    setSettings(prev => {
      if (views !== undefined) return { ...prev, modelSystemsViews: { ...prev.modelSystemsViews, [modelId]: views } }
      const next = { ...prev.modelSystemsViews }
      delete next[modelId]
      return { ...prev, modelSystemsViews: Object.keys(next).length ? next : undefined }
    })
  }

  const mappingSection = (field: MappingField) => {
    const section = MAPPING_TEXT[field]
    const editorKey = `${currentProject.projectId}-${field}-${revs[field]}`
    const onChange = (state: EditorState) => setMapping(field, state)
    return (
      <MappingSection
        key={field}
        title={section.title}
        hint={field === 'finEndpoints' && pagesOn && !pagesOn.has('utilities') ? 'One history point each.' : section.hint}
        hasValue={!!mappings[field].value}
        error={mappings[field].error}
        onLoad={value => loadMapping(field, value)}
        result={validation?.blocks[field]}
        unsetLabel={section.unsetLabel}
        unsetText={useStandardMappingKeys ? undefined : section.unsetText}
      >
        {field === 'finLivePoints' || field === 'finEndpoints' ? (
          <FinPointMapping
            key={`${editorKey}-${useStandardMappingKeys}-${schema[field]?.length ?? 0}-${[...pagesOn ?? []].join()}`}
            pages={pagesOn}
            block={field === 'finLivePoints' ? 'live' : 'history'}
            value={mappings[field].value}
            onChange={onChange}
            points={finPoints}
            results={validation?.blocks[field]?.items}
            energyPerformanceBands={energyPerformanceBands}
            suggestedKeys={useStandardMappingKeys ? schema[field] ?? [] : undefined}
            // ADNOC only: Energy Saving (history) is shown and edited in the live block's Energy Waste & Risk section; its
            // value stays in finEndpoints. loadMapping remounts the history editor, so it never holds a stale copy.
            // Other projects do not use Energy Saving: no combined section, no Energy Saving group (any saved value is kept).
            linked={field === 'finLivePoints' && adnocDashboard(settings) ? {
              value: mappings.finEndpoints.value,
              onChange: value => loadMapping('finEndpoints', value),
              results: validation?.blocks.finEndpoints?.items,
              locked: mappings.finEndpoints.error ? 'Fix the FIN Historical Endpoints error first: these four are saved with that block.' : null,
            } : undefined}
            hideSaving={field === 'finEndpoints'}
          />
        ) : field === 'finMeterProfile' ? (
          <MeterProfileEditor key={editorKey} value={mappings[field].value} onChange={onChange} results={validation?.blocks[field]?.items} suggestedKeys={schema.finMeterProfile} />
        ) : field === 'finSeverityBands' ? (
          <>
            <SeverityBandsWarning
              value={mappings[field].value}
              bandsFromBackend={severityBandsFromBackend(currentProject.projectId, selectedFinProject, schema, { connected: finConnected, schemaLoaded })}
            />
            <SeverityEditor key={editorKey} value={mappings[field].value} onChange={onChange} />
          </>
        ) : (
          <KeyValueEditor
            key={editorKey}
            value={mappings[field].value}
            kind="list"
            suggestedKeys={schema[field]}
            onChange={onChange}
            results={validation?.blocks[field]?.items}
          />
        )}
      </MappingSection>
    )
  }

  return createPortal(
    <div className="dashboard-settings-overlay">
      <div className="dashboard-settings-modal" role="dialog" aria-modal="true" aria-label="Dashboard Settings">
        <div className="dashboard-settings-header">
          <h2>
            <i className="bx bx-slider-alt" style={{ marginRight: '8px' }}></i>
            Dashboard Settings
          </h2>
          <button className="ds-close-btn" aria-label="Close Dashboard Settings" onClick={onClose}>×</button>
        </div>

        <div className="dashboard-settings-tabs">
          <button className={`ds-tab ${activeTab === 'setup' ? 'active' : ''}`} onClick={showDashboardSetup}>Dashboard Setup</button>
          <button className={`ds-tab ${activeTab === 'fin' ? 'active' : ''}`} onClick={() => setActiveTab('fin')}>FIN Config</button>
          <button className={`ds-tab ${activeTab === 'data' ? 'active' : ''}`} onClick={showAllMappings}>Data Mapping</button>
          <button className={`ds-tab ${activeTab === 'docs' ? 'active' : ''}`} onClick={() => setActiveTab('docs')}>Documents</button>
          <button className={`ds-tab ${activeTab === 'control' ? 'active' : ''}`} onClick={() => setActiveTab('control')}>Control</button>
          <button className={`ds-tab ${activeTab === 'heat' ? 'active' : ''}`} onClick={() => setActiveTab('heat')}>Heatmap</button>
          <button className={`ds-tab ${activeTab === 'models' ? 'active' : ''}`} onClick={() => setActiveTab('models')}>Disciplines</button>
          <button className={`ds-tab ${activeTab === 'navigation' ? 'active' : ''}`} onClick={() => setActiveTab('navigation')}>Navigation</button>
        </div>

        <div className="dashboard-settings-body" ref={settingsBody}>
          <div hidden={activeTab !== 'setup'}>
            <DashboardSetupPane
              key={currentProject.projectId}
              settings={mappingSettings}
              presetProject={folderHandle ? { id: currentProject.projectId, folder: folderHandle } : undefined}
              savingSettings={saving}
              onChange={setup => update('dashboard', setup)}
              onApplyPreset={handleApplyPreset}
              onMapKpi={(opener, name, source, availability) => {
                kpiReturn.current = { opener, scrollTop: settingsBody.current?.scrollTop ?? 0 }
                setKpiMapping({ name, source, availability })
                setActiveTab('data')
              }}
            />
          </div>
          
          {activeTab === 'fin' && (
            <div className="ds-setting-stack">
              <section className="ds-setting-panel" aria-labelledby="ds-fin-connection">
                <h3 id="ds-fin-connection">FIN connection</h3>
                <div className="ds-setting-grid">
                  <div className="ds-field">
                    <label htmlFor="ds-fin-url">FIN Base URL</label>
                    <input id="ds-fin-url" type="text" inputMode="url" value={settings.finBaseUrl || ''}
                      onChange={e => update('finBaseUrl', e.target.value)} />
                  </div>
                  <div className="ds-field">
                    <label htmlFor="ds-fin-project">FIN Project</label>
                    <FinProjectPicker id="ds-fin-project" value={settings.finProjectName || ''} connected={finConnected}
                      onChange={id => update('finProjectName', id)} />
                  </div>
                  <div className="ds-field">
                    <label htmlFor="ds-fin-name">Display name</label>
                    <input id="ds-fin-name" type="text" value={settings.finDisplayName || ''} placeholder={currentProject.name}
                      onChange={e => update('finDisplayName', e.target.value)} />
                    <p className="ds-setting-hint">Shown on the sign-in screen and in reports.</p>
                  </div>
                  <div className="ds-field">
                    <label htmlFor="ds-fin-timezone">Site timezone</label>
                    <input id="ds-fin-timezone" type="text" value={settings.siteTimezone || ''} placeholder={DEFAULT_SITE_TIMEZONE}
                      onChange={e => update('siteTimezone', e.target.value.trim() || undefined)} />
                    <p className="ds-setting-hint">Sets when “today” begins in the dashboard and reports.</p>
                  </div>
                  <div className="ds-field">
                    <label htmlFor="ds-fin-interval">Polling interval (ms)</label>
                    <input id="ds-fin-interval" type="number" value={settings.finInterval || 5000}
                      onChange={e => update('finInterval', parseInt(e.target.value) || 5000)} />
                  </div>
                </div>
                <label className="ds-setting-toggle ds-setting-divider">
                  <span>
                    <strong id="ds-direct-fin-label">Direct FIN API</strong>
                    <span id="ds-direct-fin-help" className="ds-setting-hint">Reads FIN from the browser. Turn it off to read through the Eko-DT backend.</span>
                  </span>
                  <input type="checkbox" checked={!!settings.finDirectMode} aria-labelledby="ds-direct-fin-label" aria-describedby="ds-direct-fin-help"
                    onChange={e => update('finDirectMode', e.target.checked)} />
                </label>
              </section>

              <section className="ds-setting-panel" aria-labelledby="ds-fin-work-orders">
                <h3 id="ds-fin-work-orders">Work orders</h3>
                <div className="ds-field">
                  <label htmlFor="ds-fin-work-query">Work-order query</label>
                  <textarea id="ds-fin-work-query" rows={2} value={settings.finWorkorderExpr || ''}
                    onChange={e => update('finWorkorderExpr', e.target.value || undefined)}
                    placeholder='sqlQuery(read(sqlConn), "SELECT * FROM your_work_order_table")'
                    aria-describedby="ds-fin-work-help" />
                  <p id="ds-fin-work-help" className="ds-setting-hint">Use a read-only FIN query. If left blank, the project uses its FIN profile’s query when available.</p>
                </div>
              </section>

              <section className="ds-setting-panel" aria-labelledby="ds-fin-reporting">
                <h3 id="ds-fin-reporting">Reporting basis</h3>
                <p className="ds-setting-hint">Enter the rates used to calculate costs and CO₂ in reports.</p>
                <div className="ds-setting-grid">
                  <div className="ds-field">
                    <label htmlFor="ds-fin-tariff">Electricity tariff (per kWh)</label>
                    <input id="ds-fin-tariff" type="number" step="any" min="0" value={settings.energyTariff ?? ''}
                      onChange={e => update('energyTariff', numberOrUndefined(e.target.value))} />
                  </div>
                  <div className="ds-field">
                    <label htmlFor="ds-fin-tariff-name">Tariff name</label>
                    <input id="ds-fin-tariff-name" type="text" value={settings.tariffName || ''} placeholder="e.g. DEWA-C 2026-Q3"
                      onChange={e => update('tariffName', e.target.value.trim() || undefined)} />
                  </div>
                  <div className="ds-field">
                    <label htmlFor="ds-fin-gas-tariff">Gas tariff (per m³)</label>
                    <input id="ds-fin-gas-tariff" type="number" step="any" min="0" value={settings.gasTariff ?? ''}
                      onChange={e => update('gasTariff', numberOrUndefined(e.target.value))} />
                  </div>
                  <div className="ds-field">
                    <label htmlFor="ds-fin-currency">Currency</label>
                    <input id="ds-fin-currency" type="text" value={settings.currency || ''} placeholder={DEFAULT_CURRENCY} maxLength={3}
                      onChange={e => update('currency', e.target.value.trim().toUpperCase() || undefined)} />
                  </div>
                  <div className="ds-field">
                    <label htmlFor="ds-fin-co2">CO₂ factor (kg per kWh)</label>
                    <input id="ds-fin-co2" type="number" step="any" min="0" value={settings.co2Factor ?? ''}
                      onChange={e => update('co2Factor', numberOrUndefined(e.target.value))} />
                  </div>
                  <div className="ds-field">
                    <label htmlFor="ds-fin-co2-name">CO₂ factor source</label>
                    <input id="ds-fin-co2-name" type="text" value={settings.co2FactorName || ''} placeholder="e.g. DEWA grid 2025"
                      onChange={e => update('co2FactorName', e.target.value.trim() || undefined)} />
                  </div>
                </div>
              </section>

              <section className="ds-setting-panel" aria-labelledby="ds-fin-weather">
                <h3 id="ds-fin-weather">Weather</h3>
                <div className="ds-field">
                  <label htmlFor="ds-fin-weather-key">OpenWeatherMap API key</label>
                  <input id="ds-fin-weather-key" type="text" value={settings.weatherApiKey || ''}
                    onChange={e => update('weatherApiKey', e.target.value)} />
                </div>
                <div className="ds-setting-grid">
                  <div className="ds-field">
                    <label htmlFor="ds-fin-lat">Latitude</label>
                    <input id="ds-fin-lat" type="number" value={settings.weatherLat ?? 0}
                      onChange={e => update('weatherLat', parseFloat(e.target.value) || 0)} />
                  </div>
                  <div className="ds-field">
                    <label htmlFor="ds-fin-lon">Longitude</label>
                    <input id="ds-fin-lon" type="number" value={settings.weatherLon ?? 0}
                      onChange={e => update('weatherLon', parseFloat(e.target.value) || 0)} />
                  </div>
                </div>
              </section>

              {!dashboardSetup && (
                <section className="ds-setting-panel" aria-labelledby="ds-fin-display">
                  <h3 id="ds-fin-display">Dashboard defaults</h3>
                  <label className="ds-setting-toggle">
                    <span><strong>Show demo figures</strong><span className="ds-setting-hint">Use sample values for the selected sample data and dashboard layout.</span></span>
                    <input type="checkbox" checked={settings.dashboardDemo === true}
                      onChange={e => update('dashboardDemo', e.target.checked || undefined)} />
                  </label>
                  <div className="ds-setting-grid ds-setting-divider">
                    <div className="ds-field">
                      <label htmlFor="ds-fin-sample">Sample data</label>
                      <select id="ds-fin-sample" value={settings.dashboardSampleData || ''}
                        onChange={e => update('dashboardSampleData', e.target.value || undefined)}>
                        <option value="">Marsa Al Arab</option>
                        <option value="adnoc">ADNOC</option>
                        <option value="medical">Medical centre</option>
                      </select>
                    </div>
                    <div className="ds-field">
                      <label htmlFor="ds-fin-modules">Module set</label>
                      <select id="ds-fin-modules" value={settings.dashboardModules || ''}
                        onChange={e => update('dashboardModules', e.target.value || undefined)}>
                        <option value="">Standard</option>
                        <option value="extended">Extended</option>
                      </select>
                    </div>
                  </div>
                  <p className="ds-setting-hint">Sample data and module changes apply the next time the dashboard opens.</p>
                </section>
              )}
            </div>
          )}

          {activeTab === 'data' && kpiMapping && (
            <section className="ds-kpi-mapping" aria-label="KPI FIN inputs">
              <div className="ds-kpi-mapping-nav">
                <button className="ds-btn ds-btn-secondary" type="button" onClick={showDashboardSetup}>
                  <i className="bx bx-arrow-back" aria-hidden="true" /> Back to Dashboard Setup
                </button>
                <button className="ds-btn ds-btn-secondary" type="button" onClick={showAllMappings}>All mappings</button>
              </div>
              <div className="ds-kpi-mapping-copy">
                <h3 className="ds-section-title" ref={kpiMappingTitle} tabIndex={-1}>{kpiMapping.name} · Data source</h3>
                <p>{kpiMapping.source.summary}</p>
                {kpiMapping.availability && <p className="ds-hint">{kpiMapping.availability}</p>}
                {(kpiMapping.source.live?.length || kpiMapping.source.history?.length) ? (
                  <p className="ds-hint">{dashboardSetup?.mode === 'demo'
                    ? 'These FIN mappings apply in Live mode.'
                    : selectedFinProject
                      ? `FIN project · ${selectedFinProject}`
                      : 'Select a FIN project in FIN Config.'}</p>
                ) : null}
              </div>
              <KpiProjectSources source={kpiMapping.source} settings={mappingSettings} points={finPoints}
                onFinConfig={() => setActiveTab('fin')} />
              {kpiMapping.source.bindings?.length ? (
                <DashboardEnergyMappings settings={mappingSettings} inputs={kpiMapping.source.bindings} onChange={setup => update('dashboard', setup)} />
              ) : null}
              {([
                ['live', 'finLivePoints', 'Live readings'],
                ['history', 'finEndpoints', 'Chart history'],
              ] as const).map(([block, field, label]) => {
                const keys = kpiInputKeys(kpiMapping.source, mappingSettings, block)
                if (!keys.length) return null
                return (
                  <section className="ds-kpi-mapping-input" key={block} aria-label={label}>
                    <h4>{label}</h4>
                    {mappings[field].error ? (
                      <p className="ds-hint" role="alert">Fix the {label} error under All mappings to edit these inputs.</p>
                    ) : (
                      <FinPointMapping key={keys.join(',')} block={block} value={mappings[field].value} focusKeys={keys}
                        onChange={state => loadMapping(field, state.value)} points={finPoints} results={validation?.blocks[field]?.items}
                        energyPerformanceBands={energyPerformanceBands} />
                    )}
                  </section>
                )
              })}
            </section>
          )}
          {/* Keep edits when switching tabs or opening a KPI's inputs. */}
          <div className="ds-setting-stack" hidden={activeTab !== 'data' || !!kpiMapping}>
            <section className="ds-setting-panel" aria-labelledby="ds-mapping-title">
              <div className="ds-setting-heading">
                <h3 id="ds-mapping-title">FIN mappings</h3>
                {selectedFinProject && <span className="ds-setting-hint">{selectedFinProject}</span>}
              </div>
              <p className="ds-setting-hint" data-testid="fin-resources-status" role="status">
                {!selectedFinProject ? 'Choose a FIN project in FIN Config.'
                  : !finConnected ? 'Sign in to FIN to load points and validate mappings.'
                  : resources?.project !== selectedFinProject ? 'Loading FIN points…'
                  : resources.state === 'error' ? 'Could not load FIN points. You can enter point IDs manually.'
                  : `${resources.items.length} FIN ${resources.items.length === 1 ? 'point' : 'points'} available${resources.truncated ? ' (limited list)' : ''}`}
              </p>
              <div className="ds-setting-actions">
                <button type="button" className="ds-btn ds-btn-secondary ds-setting-outline"
                  disabled={!finConnected || validating || validateBlocked}
                  title={validateBlocked && finConnected ? 'Save the FIN project selection before validating' : undefined}
                  onClick={handleValidate}>
                  {validating ? 'Validating…' : 'Validate Mapping'}
                </button>
                <button type="button" className="ds-btn ds-btn-secondary ds-setting-outline" onClick={() => csvInput.current?.click()}>Import mapping CSV</button>
                <button type="button" className="ds-btn ds-btn-secondary ds-setting-outline" onClick={downloadMappingCsv}>Download mapping CSV</button>
                <button type="button" className="ds-btn ds-btn-secondary ds-setting-outline" disabled={!finPoints?.length}
                  onClick={downloadPointsCsv}>Download FIN point list</button>
                <input ref={csvInput} type="file" accept=".csv,text/csv" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importCsv(f) }} />
              </div>
              {finConnected && validateBlocked && !validating && (
                <p className="ds-setting-hint">Save the FIN project selection before validating.</p>
              )}
              {validation && <p className="ds-setting-hint" role="status">{validation.valid ? 'Validation complete.' : 'Review the marked mapping sections.'}</p>}
              {validateError && <p className="ds-setting-error" role="alert">{validateError}</p>}
              {csvNotice && <p className="ds-setting-hint" data-testid="csv-notice" role="status">{csvNotice}</p>}
            </section>

            {MAPPING_SECTIONS.map(mappingSection)}

            {(energyOn || !!settings.finPowerBoards?.length || !!boardsError) && (
              <MappingSection
                title="Power boards"
                hint="The boards on Energy › Consumption. Name each board and choose its FIN point; charts read the same point's history when FIN keeps it."
                hasValue={!!settings.finPowerBoards?.length}
                unsetText="Add a board to use the project’s own list on Energy › Consumption."
                error={boardsError ?? undefined}
                onLoad={() => { update('finPowerBoards', undefined); setBoardsRev(r => r + 1) }}
              >
                <PowerBoardsEditor
                  key={`${currentProject.projectId}-boards-${boardsRev}`}
                  value={settings.finPowerBoards}
                  points={finPoints}
                  onChange={boards => update('finPowerBoards', boards)}
                />
              </MappingSection>
            )}

            {pagesOn?.has('datacentre') && (
              <MappingSection
                title="Data Centre Equipment"
                hint="The equipment on the Data Centre pages, and the FIN point behind each reading. Not mapped shows --."
                hasValue={!!settings.finDcEquipment?.length}
                unsetText="Nothing mapped yet. The Data Centre pages show no FIN equipment until it is listed here."
                onLoad={() => { update('finDcEquipment', undefined); setDcRev(r => r + 1) }}
              >
                <DcEquipmentEditor
                  key={`${currentProject.projectId}-dc-${dcRev}`}
                  value={settings.finDcEquipment}
                  points={finPoints}
                  onChange={rows => update('finDcEquipment', rows)}
                />
              </MappingSection>
            )}

            {(energyOn || !!settings.finMeters?.length || !!metersError || !!currentProject.apiSettings?.finMeterProfile || !!mappings.finMeterProfile.error) && (
              <MappingSection
                title="Meters"
                hint="Choose each meter’s energy point and an optional baseline for Energy › Anomalies."
                hasValue={!!settings.finMeters?.length}
                unsetText="No meters set. The charts and cards use meters linked in Power Boards, or all meters FIN reports if there are no linked meters."
                error={metersError ?? undefined}
                attention={!!mappings.finMeterProfile.error || validation?.blocks.finMeterProfile?.status === 'not_found'}
                onLoad={() => { update('finMeters', undefined); setMetersRev(r => r + 1) }}
              >
                <label className="ds-setting-toggle">
                  <span>
                    <strong id="ds-anom-meters-label">Show all meters in Anomalies charts and cards</strong>
                    <span className="ds-setting-hint" id="ds-anom-meters-help">With this off, charts and cards use Main meters first, then linked boards when no meter is marked Main. PMU Measurements lists all meters.</span>
                  </span>
                  <input type="checkbox" checked={settings.anomalyAllMeters === true} aria-labelledby="ds-anom-meters-label" aria-describedby="ds-anom-meters-help"
                    onChange={e => update('anomalyAllMeters', e.target.checked || undefined)} />
                </label>
                <MetersEditor
                  key={`${currentProject.projectId}-meters-${metersRev}`}
                  value={settings.finMeters}
                  points={finPoints}
                  prefix={typeof mappings.finMeterProfile.value?.prefix === 'string' && mappings.finMeterProfile.value.prefix.trim() ? mappings.finMeterProfile.value.prefix : 'PMU'}
                  onChange={meters => update('finMeters', meters)}
                />
                {mappingSection('finMeterProfile')}
              </MappingSection>
            )}

            <details className="ds-mapping-section">
              <summary>Chart settings</summary>
              <div className="ds-mapping-content">
                {(energyOn || Object.keys(settings.dashboard?.bindings ?? {}).length > 0) && (
                  <DashboardEnergyMappings settings={mappingSettings} onChange={setup => update('dashboard', setup)} />
                )}
                {(energyOn || settings.energyFromHourly === true) && (
                  <label className="ds-setting-toggle">
                    <span>
                      <strong id="ds-hourly-energy-label">Use hourly history for energy consumption</strong>
                      <span id="ds-hourly-energy-help" className="ds-setting-hint">Use one point’s history for hourly, daily, weekly and monthly totals. A mapped monthly point supplies the monthly total.</span>
                    </span>
                    <input type="checkbox" checked={settings.energyFromHourly === true} aria-labelledby="ds-hourly-energy-label" aria-describedby="ds-hourly-energy-help"
                      onChange={e => update('energyFromHourly', e.target.checked || undefined)} />
                  </label>
                )}
                <div className="ds-setting-divider ds-setting-stack">
                  <div>
                    <h3>Equipment chart points</h3>
                    <p className="ds-setting-hint">Enter a FIN point name to override automatic matching for temperature or setpoint.</p>
                  </div>
                  <div className="ds-setting-grid">
                    <div className="ds-field">
                      <label htmlFor="ds-ahu-temp">AHU temperature</label>
                      <input id="ds-ahu-temp" type="text" value={settings.ahuTemp || ''} placeholder="Supply air, then return air"
                        onChange={e => update('ahuTemp', e.target.value || undefined)} />
                    </div>
                    <div className="ds-field">
                      <label htmlFor="ds-ahu-setpoint">AHU setpoint</label>
                      <input id="ds-ahu-setpoint" type="text" value={settings.ahuSetpoint || ''} placeholder="Automatic"
                        onChange={e => update('ahuSetpoint', e.target.value || undefined)} />
                    </div>
                    <div className="ds-field">
                      <label htmlFor="ds-fcu-temp">FCU temperature</label>
                      <input id="ds-fcu-temp" type="text" value={settings.fcuTemp || ''} placeholder="Zone temperature, then space temperature"
                        onChange={e => update('fcuTemp', e.target.value || undefined)} />
                    </div>
                    <div className="ds-field">
                      <label htmlFor="ds-fcu-setpoint">FCU setpoint</label>
                      <input id="ds-fcu-setpoint" type="text" value={settings.fcuSetpoint || ''} placeholder="Automatic"
                        onChange={e => update('fcuSetpoint', e.target.value || undefined)} />
                    </div>
                  </div>
                </div>
              </div>
            </details>

            <details className="ds-mapping-section">
              <summary>
                <span>Advanced</span>
                {mappings.finEquipmentClasses.error && <span className="ds-setting-error">Needs attention</span>}
              </summary>
              <div className="ds-mapping-content">{mappingSection('finEquipmentClasses')}</div>
            </details>
          </div>

          <div className="ds-setting-stack" hidden={activeTab !== 'docs'}>
            <section className="ds-documents" aria-labelledby="ds-documents-title">
              <div className="ds-setting-heading">
                <h3 id="ds-documents-title">O&M and warranty</h3>
                {(!!settings.finDocuments?.length || !!docsError) && (
                  <button type="button" className="ds-setting-link" aria-label="Clear O&M and warranty"
                    onClick={() => { update('finDocuments', undefined); setDocsError(null); setDocsRev(r => r + 1) }}>Clear</button>
                )}
              </div>
              <p className="ds-setting-hint">Equipment groups and their manuals.</p>
              {!settings.finDocuments?.length && !docsError && (
                <p className="ds-setting-hint">Marsa Al Arab uses its bundled document catalogue until equipment groups are saved here.</p>
              )}
              {docsError && <p className="ds-setting-error" role="alert">{docsError}</p>}
              {docsLoadedFor === currentProject.projectId && (
                <FinDocumentsEditor
                  key={`${currentProject.projectId}-docs-${docsRev}`}
                  value={settings.finDocuments}
                  finProject={selectedFinProject}
                  finConnected={finConnected}
                  onChange={(families, error) => { update('finDocuments', families); setDocsError(error) }}
                />
              )}
            </section>
          </div>

          {activeTab === 'control' && (
            <div className="ds-pane">
              <PointApprovals projectId={currentProject.projectId} finProject={currentProject.apiSettings?.finProjectName?.trim() || ''}
                directMode={currentProject.apiSettings?.finDirectMode === true} />
              <PointControlEditor value={settings.pointControl} onChange={next => update('pointControl', next)} />
            </div>
          )}

          {activeTab === 'heat' && (
            <HeatmapPane
              key={currentProject.projectId}
              heat={settings.heatmap}
              floors={heatFloors}
              models={loadedModels.map(m => m.originalFileName).filter(Boolean)}
              storeys={heatStoreys}
              sample={adnocDashboard(settings) ? 'adnoc' : (dashboardSetup?.template ?? settings.dashboardSampleData)}
              allowSampleReadings={!dashboardSetup || (dashboardSetup.mode !== 'live' && dashboardSetup.template !== 'neutral')}
              onChange={next => update('heatmap', next)}
            />
          )}

          {activeTab === 'navigation' && <NavigationPane nav={navDraft} onChange={setNavDraft} />}

          {activeTab === 'models' && (
            <section className="ds-setting-panel ds-connected-setting">
              <label className="ds-setting-toggle">
                <span>
                  <strong id="ds-connected-label">Connected equipment</strong>
                  <span id="ds-connected-help" className="ds-setting-hint">The equipment card lists the ducts, pipes, grilles and other units each unit is joined to in the MEP models, and can show them in 3D. A model converted before ports were kept must be converted again.</span>
                </span>
                <input type="checkbox" checked={settings.connectedEquipment === true} aria-labelledby="ds-connected-label" aria-describedby="ds-connected-help"
                  onChange={e => update('connectedEquipment', e.target.checked || undefined)} />
              </label>
            </section>
          )}

          {activeTab === 'models' && (
            <DisciplinePane
              projectModels={currentProject.models}
              loaded={loadedModels}
              chosen={settings.modelDisciplines}
              systemsViews={settings.modelSystemsViews}
              onChange={setModelDiscipline}
              onSystemsViewsChange={setSystemsViews}
            />
          )}

        </div>

        <div className="dashboard-settings-footer">
          {saveError && <span style={{ color: 'var(--red)', fontSize: '12px', marginRight: 'auto' }}>{saveError}</span>}
          <button className="ds-btn ds-btn-secondary" onClick={onClose}>Cancel</button>
          <button className="ds-btn ds-btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
