import type { ProjectApiSettings } from '@/types'
import type { DashboardModuleId } from './contracts'

export type DashboardTemplate = 'neutral' | 'medical'
export type DashboardMode = 'live' | 'demo'

export const DASHBOARD_INPUTS = {
  energyTotal: { label: 'Energy total', mapping: 'finLivePoints' },
  energyHistory: { label: 'Energy history', mapping: 'finEndpoints' },
} as const

export type DashboardInputId = keyof typeof DASHBOARD_INPUTS

export interface DashboardSetup {
  version: 1
  template: DashboardTemplate
  mode: DashboardMode
  modules?: Partial<Record<DashboardModuleId, boolean>>
  startModule?: DashboardModuleId
  bindings?: Partial<Record<DashboardInputId, string>>
}

interface ModuleDefinition {
  id: DashboardModuleId
  label: string
  tier: 'core' | 'add-on'
  medicalDefault?: boolean
  inputs?: readonly DashboardInputId[]
}

// Only modules with existing pages are offered. The sidebar Alarm Center joins this
// catalog when its project eligibility and shared alarm workflow are implemented.
export const DASHBOARD_MODULES: readonly ModuleDefinition[] = [
  { id: 'overview', label: 'Overview', tier: 'core' },
  { id: 'systems', label: 'Systems', tier: 'add-on', medicalDefault: true },
  { id: 'energy', label: 'Energy', tier: 'add-on', medicalDefault: true, inputs: ['energyTotal', 'energyHistory'] },
  { id: 'utilities', label: 'Utilities', tier: 'add-on' },
  { id: 'assets', label: 'Assets', tier: 'add-on', medicalDefault: true },
  { id: 'spaces', label: 'Spaces', tier: 'add-on', medicalDefault: true },
  { id: 'esg', label: 'ESG', tier: 'add-on', medicalDefault: true },
  { id: 'maintenance', label: 'Maintenance', tier: 'add-on', medicalDefault: true },
  { id: 'security', label: 'Security and life safety', tier: 'add-on', medicalDefault: true },
]

export function defaultDashboardSetup(template: DashboardTemplate = 'neutral'): DashboardSetup {
  return { version: 1, template, mode: 'live' }
}

export function enabledDashboardModules(setup: DashboardSetup): DashboardModuleId[] {
  return DASHBOARD_MODULES.filter(module => {
    const override = setup.modules?.[module.id]
    return module.tier === 'core' ||
      (typeof override === 'boolean' ? override : setup.template === 'medical' && module.medicalDefault === true)
  }).map(module => module.id)
}

function supportedSetup(setup: DashboardSetup | undefined): setup is DashboardSetup {
  return setup?.version === 1 && (setup.template === 'neutral' || setup.template === 'medical') &&
    (setup.mode === 'live' || setup.mode === 'demo')
}

export function dashboardSetupProblem(settings: ProjectApiSettings): string | null {
  const setup = settings.dashboard
  if (setup === undefined) return null
  if (!supportedSetup(setup)) return 'Choose a supported dashboard template and data mode.'
  if (setup.modules !== undefined && (!setup.modules || typeof setup.modules !== 'object' || Array.isArray(setup.modules))) {
    return 'Dashboard Setup needs a valid set of page choices.'
  }
  if (setup.bindings !== undefined && (!setup.bindings || typeof setup.bindings !== 'object' || Array.isArray(setup.bindings))) {
    return 'Dashboard Setup needs valid data bindings.'
  }
  for (const [id, enabled] of Object.entries(setup.modules ?? {})) {
    const module = DASHBOARD_MODULES.find(module => module.id === id)
    if (!module || typeof enabled !== 'boolean' || (module.tier === 'core' && !enabled)) {
      return `Dashboard Setup cannot change the ${id} module.`
    }
  }
  if (setup.startModule && !enabledDashboardModules(setup).includes(setup.startModule)) {
    return 'Choose an enabled page to open first.'
  }
  for (const [id, key] of Object.entries(setup.bindings ?? {})) {
    if (!Object.prototype.hasOwnProperty.call(DASHBOARD_INPUTS, id)) return `Unknown dashboard input ${id}.`
    const input = DASHBOARD_INPUTS[id as DashboardInputId]
    if (typeof key !== 'string' || !bindingKeys(settings, input.mapping).includes(key)) {
      return `Choose a Data Mapping key for ${input.label.toLowerCase()}.`
    }
  }
  return null
}

export function bindingKeys(settings: ProjectApiSettings, field: 'finLivePoints' | 'finEndpoints'): string[] {
  return Object.entries(settings[field] ?? {})
    .filter(([, value]) => typeof value === 'string' && value.trim())
    .map(([key]) => key)
    .sort()
}

/** Absent or future-version settings keep the existing project path. */
export function resolveDashboardSetup(settings: ProjectApiSettings) {
  const setup = settings.dashboard
  if (!supportedSetup(setup)) return null
  const modules = enabledDashboardModules(setup)
  const bindings: DashboardSetup['bindings'] = {}
  for (const id of Object.keys(DASHBOARD_INPUTS) as DashboardInputId[]) {
    const key = setup.bindings?.[id]
    if (key && bindingKeys(settings, DASHBOARD_INPUTS[id].mapping).includes(key)) bindings[id] = key
  }
  return {
    template: setup.template,
    mode: setup.mode,
    modules,
    startModule: setup.startModule && modules.includes(setup.startModule) ? setup.startModule : 'overview',
    bindings,
    hasLiveSource: typeof settings.finProjectName === 'string' && !!settings.finProjectName.trim(),
  }
}
