import { GROUP_ORDER } from '../layerGroups'
import type { DashboardLayerId, LayerPreset, LayerSelection } from './contracts'

const validGroups = new Set(GROUP_ORDER.filter((id): id is DashboardLayerId => id !== 'spaces'))

function readSelection(value: LayerSelection): LayerSelection | null {
  if (value?.mode === 'default') return { mode: 'default' }
  if (value?.mode !== 'custom' || !Array.isArray(value.visibleGroupIds)) return null
  return { mode: 'custom', visibleGroupIds: Array.from(new Set(value.visibleGroupIds.filter(id => validGroups.has(id)))) }
}

export function createLayerPresetStore(projectId: string, storage: Storage) {
  const key = `dashboard-layer-presets-v1:${projectId}`
  function list(): LayerPreset[] {
    try {
      const data: unknown = JSON.parse(storage.getItem(key) ?? '[]')
      if (!Array.isArray(data)) return []
      return data.flatMap((preset: LayerPreset) => {
        if (typeof preset?.id !== 'string' || typeof preset.name !== 'string') return []
        const selection = readSelection(preset.selection)
        return selection ? [{ id: preset.id, name: preset.name, selection }] : []
      })
    } catch {
      return []
    }
  }
  function save(name: string, requested: LayerSelection): LayerPreset {
    const selection = readSelection(requested)
    const caption = name.trim()
    if (!caption || !selection) throw new Error('Enter a name for this layer preset.')
    const presets = list()
    const id = caption.toLowerCase()
    const preset = { id, name: caption, selection }
    storage.setItem(key, JSON.stringify([...presets.filter(item => item.id !== id), preset]))
    return preset
  }
  function remove(id: string): void {
    storage.setItem(key, JSON.stringify(list().filter(preset => preset.id !== id)))
  }
  return { list, save, remove }
}
