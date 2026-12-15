import { createStore, get, update } from 'idb-keyval'
import type { ProjectApiSettings } from '@/types'
import { editPresetLibrary, sortPresets, STUDIO_PRESETS_ENDPOINT, type DashboardPreset, type PresetChange, type PresetLayout } from './presetLibrary'
import { DASHBOARD_NAME_LENGTH, dashboardSetupProblem, resolveDashboardSetup, type DashboardSetup } from './setup'

export type { DashboardPreset } from './presetLibrary'

export interface DashboardPresetProject {
  id: string
  folder: FileSystemDirectoryHandle
}

const presetStore = createStore('ifcviewer-dashboard-presets', 'presets')
const presetKey = 'layouts-v1'
const projectPresetFile = 'dashboard-presets.json'
type PresetLocation = DashboardPresetProject | 'studio'

async function readProjectPresets(file: FileSystemFileHandle): Promise<DashboardPreset[]> {
  const text = await (await file.getFile()).text()
  if (!text.trim()) return []
  const presets: DashboardPreset[] = JSON.parse(text)
  if (!Array.isArray(presets) || presets.some(preset =>
    typeof preset?.id !== 'string' || typeof preset.name !== 'string' || preset.layout?.version !== 1)) {
    throw new Error('The project preset file is invalid.')
  }
  return sortPresets(presets)
}

export async function listDashboardPresets(project?: DashboardPresetProject): Promise<DashboardPreset[]> {
  if (!project) return await get<DashboardPreset[]>(presetKey, presetStore) ?? []
  try {
    return await readProjectPresets(await project.folder.getFileHandle(projectPresetFile))
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotFoundError') return []
    throw error
  }
}

export async function listStudioDashboardPresets(): Promise<DashboardPreset[] | null> {
  const response = await fetch(STUDIO_PRESETS_ENDPOINT, { cache: 'no-store' })
  if ([403, 404].includes(response.status) || !response.headers.get('content-type')?.includes('application/json')) return null
  if (!response.ok) throw new Error('Could not open the Studio preset library.')
  const data = await response.json()
  if (!Array.isArray(data.presets)) throw new Error('Could not open the Studio preset library.')
  return data.presets
}

async function updatePresets(change: PresetChange, location?: PresetLocation): Promise<DashboardPreset[]> {
  if (location === 'studio') {
    const response = await fetch(STUDIO_PRESETS_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(change),
    })
    const result = await response.json().catch(() => ({}))
    if (!response.ok || !Array.isArray(result.presets)) throw new Error(result.error || 'Could not save the Studio preset library.')
    return result.presets
  }
  if (location) {
    return navigator.locks.request(`eko:dashboard-presets:${location.id}`, async () => {
      const file = await location.folder.getFileHandle(projectPresetFile, { create: true })
      // Dev and Preview have separate Web Locks. Also hold the file lock across the read and write.
      const options: FileSystemCreateWritableOptions & { mode: 'exclusive' } = { mode: 'exclusive' }
      const writer = await file.createWritable(options).catch(error => {
        if (error instanceof DOMException && error.name === 'NoModificationAllowedError') {
          throw new Error('Another window is saving project presets. Try again.')
        }
        throw error
      })
      try {
        const updated = editPresetLibrary(await readProjectPresets(file), change)
        await writer.write(JSON.stringify(updated, null, 2))
        await writer.close()
        return updated
      } catch (error) {
        await writer.abort().catch(() => {})
        throw error
      }
    })
  }
  let updated: DashboardPreset[] = []
  await update<DashboardPreset[]>(presetKey, (stored = []) => {
    updated = editPresetLibrary(stored, change)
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

export async function saveDashboardPreset(name: string, settings: ProjectApiSettings, location?: PresetLocation) {
  const trimmed = name.trim()
  if (!trimmed || trimmed.length > DASHBOARD_NAME_LENGTH) {
    throw new Error(`Enter a preset name up to ${DASHBOARD_NAME_LENGTH} characters.`)
  }
  const preset: DashboardPreset = {
    id: crypto.getRandomValues(new Uint32Array(4)).join('-'),
    name: trimmed,
    layout: layoutToSave(settings),
  }

  const presets = await updatePresets({ action: 'add', preset }, location)
  return { preset, presets }
}

export function copyDashboardPreset(preset: DashboardPreset, location: PresetLocation) {
  return updatePresets({ action: 'add', preset }, location)
}

export function updateDashboardPreset(id: string, settings: ProjectApiSettings, location?: PresetLocation) {
  const layout = layoutToSave(settings)
  return updatePresets({ action: 'update', id, layout }, location)
}

export function deleteDashboardPreset(id: string, location?: PresetLocation) {
  return updatePresets({ action: 'delete', id }, location)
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
