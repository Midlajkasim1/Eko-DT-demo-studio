import { createStore, get, update } from 'idb-keyval'
import type { ProjectApiSettings } from '@/types'
import { DASHBOARD_NAME_LENGTH, dashboardSetupProblem, resolveDashboardSetup, type DashboardSetup } from './setup'

type PresetLayout = Pick<DashboardSetup,
  'version' | 'template' | 'modules' | 'subpages' | 'lockedPages' | 'kpis' | 'pageNames' | 'pageOrder' |
  'kpiNames' | 'kpiOrder' | 'startModule' | 'startSubpage' | 'alarmCenterPlace'>

export interface DashboardPreset {
  id: string
  name: string
  layout: PresetLayout
}

const presetStore = createStore('ifcviewer-dashboard-presets', 'presets')
const presetKey = 'layouts-v1'

export async function listDashboardPresets(): Promise<DashboardPreset[]> {
  return await get<DashboardPreset[]>(presetKey, presetStore) ?? []
}

async function updatePresets(edit: (presets: DashboardPreset[]) => DashboardPreset[]) {
  let updated: DashboardPreset[] = []
  await update<DashboardPreset[]>(presetKey, (stored = []) => {
    updated = edit(stored).sort((a, b) => a.name.localeCompare(b.name))
    return updated
  }, presetStore)
  return updated
}

function presetLayout(settings: ProjectApiSettings): PresetLayout | undefined {
  const setup = settings.dashboard
  const resolved = resolveDashboardSetup(settings)
  if (!setup || !resolved) return undefined

  return {
    version: 1,
    template: resolved.template,
    modules: setup.modules,
    subpages: setup.subpages,
    lockedPages: setup.lockedPages,
    kpis: setup.kpis,
    pageNames: resolved.pageNames,
    pageOrder: resolved.pageOrder,
    kpiNames: resolved.kpiNames,
    kpiOrder: resolved.kpiOrder,
    startModule: resolved.startModule,
    startSubpage: resolved.startSubpage,
    alarmCenterPlace: setup.alarmCenterPlace,
  }
}

function layoutToSave(settings: ProjectApiSettings): PresetLayout {
  const layout = presetLayout(settings)
  if (!layout) throw new Error('Choose a dashboard template before saving a preset.')
  const problem = dashboardSetupProblem(settings)
  if (problem) throw new Error(problem)
  return layout
}

function layoutKey(layout: PresetLayout): string {
  return JSON.stringify({
    ...layout,
    modules: layout.modules ?? {},
    subpages: layout.subpages ?? {},
    lockedPages: [...new Set(layout.lockedPages)].sort(),
    kpis: layout.kpis ?? {},
  }, (_, value) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
    : value)
}

export function dashboardPresetHasChanges(preset: DashboardPreset, settings: ProjectApiSettings): boolean {
  const current = presetLayout(settings)
  if (!current) return false
  const applied = presetLayout({ ...settings, dashboard: applyDashboardPreset(preset, settings) })
  return !applied || layoutKey(current) !== layoutKey(applied)
}

export async function saveDashboardPreset(name: string, settings: ProjectApiSettings) {
  const trimmed = name.trim()
  if (!trimmed || trimmed.length > DASHBOARD_NAME_LENGTH) {
    throw new Error(`Enter a preset name up to ${DASHBOARD_NAME_LENGTH} characters.`)
  }
  const preset: DashboardPreset = {
    id: crypto.getRandomValues(new Uint32Array(4)).join('-'),
    name: trimmed,
    layout: layoutToSave(settings),
  }

  const presets = await updatePresets(stored => {
    if (stored.some(item => item.name.toLowerCase() === trimmed.toLowerCase())) {
      throw new Error('That preset name is already in use.')
    }
    return [...stored, preset]
  })
  return { preset, presets }
}

export function updateDashboardPreset(id: string, settings: ProjectApiSettings) {
  const layout = layoutToSave(settings)
  return updatePresets(stored => {
    if (!stored.some(preset => preset.id === id)) throw new Error('The selected preset is no longer in this browser’s library.')
    return stored.map(preset => preset.id === id ? { ...preset, layout } : preset)
  })
}

export function deleteDashboardPreset(id: string) {
  return updatePresets(stored => stored.filter(preset => preset.id !== id))
}

export function applyDashboardPreset(preset: DashboardPreset, settings: ProjectApiSettings): DashboardSetup {
  const current = resolveDashboardSetup(settings)
  const setup: DashboardSetup = {
    ...preset.layout,
    appliedPresetId: preset.id,
    mode: current?.mode ?? (settings.dashboardDemo === true ? 'demo' : 'live'),
    bindings: current ? settings.dashboard?.bindings : undefined,
    extras: current ? settings.dashboard?.extras : undefined,
  }

  // The destination decides which routes are available, including the Hospital Schematic.
  const resolved = resolveDashboardSetup({ ...settings, dashboard: setup })
  return { ...setup, startModule: resolved?.startModule, startSubpage: resolved?.startSubpage }
}
