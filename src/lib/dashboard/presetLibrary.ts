import type { DashboardSetup } from './setup'

export const STUDIO_PRESETS_ENDPOINT = '/api/studio/dashboard-presets'
export const presetLayoutFields = [
  'version', 'template', 'modules', 'subpages', 'lockedPages', 'kpis', 'pageNames', 'pageOrder',
  'kpiNames', 'kpiOrder', 'startModule', 'startSubpage', 'alarmCenterPlace',
] as const satisfies readonly (keyof DashboardSetup)[]

export type PresetLayout = Pick<DashboardSetup, (typeof presetLayoutFields)[number]>

export interface DashboardPreset {
  id: string
  name: string
  layout: PresetLayout
}

export type PresetChange =
  | { action: 'add'; preset: DashboardPreset }
  | { action: 'update'; id: string; layout: PresetLayout }
  | { action: 'delete'; id: string }

export const sortPresets = (presets: DashboardPreset[]) => presets.sort((a, b) => a.name.localeCompare(b.name))

export function editPresetLibrary(stored: DashboardPreset[], change: PresetChange): DashboardPreset[] {
  if (change.action === 'add') {
    const { preset } = change
    if (stored.some(item => item.id === preset.id)) return stored
    if (stored.some(item => item.name.toLowerCase() === preset.name.toLowerCase())) {
      throw new Error('That preset name is already in use.')
    }
    return sortPresets([...stored, preset])
  }
  if (change.action === 'delete') return stored.filter(preset => preset.id !== change.id)
  if (!stored.some(preset => preset.id === change.id)) throw new Error('The selected preset is no longer in this library.')
  return stored.map(preset => preset.id === change.id ? { ...preset, layout: change.layout } : preset)
}
