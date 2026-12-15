import type { ProjectApiSettings } from '@/types'
import { catalogEntry } from '@/lib/finMappingCatalog'
import { finPointLabelsEnabled, hospitalHvacEnabled } from '@/lib/hospitalHvac'
import { PLUGIN_TEMPLATES, pluginModule } from '../../modules/registry'
import type { DashboardModuleId } from './contracts'
import { DASHBOARD_KPIS, DASHBOARD_MODULES, DASHBOARD_WIDGETS, templateContent, type DashboardKpiAvailability } from './catalog'
import { OPTIONAL_ENERGY_WASTE_KPIS } from './energyKpis'

export const DASHBOARD_TEMPLATES = {
  neutral: 'Custom',
  medical: 'Medical',
  adnoc: 'ADNOC',
  marsa: 'Marsa Al Arab',
  ...PLUGIN_TEMPLATES,
} as const

export type DashboardTemplate = keyof typeof DASHBOARD_TEMPLATES
/** hybrid = "Live + Demo" (Medical, and a plug-in that offers it): FIN readings where there are any, the sample data everywhere else */
export type DashboardMode = 'live' | 'demo' | 'hybrid'

/** The templates with a Live + Demo mode */
export function offersHybrid(template: DashboardTemplate): boolean {
  return template === 'medical' || pluginModule(template)?.hybrid === true
}

/** The pages and subpages that are on, for a template whose Data Mapping lists only their readings; null = list every reading */
export function mappingPages(settings: ProjectApiSettings): ReadonlySet<string> | null {
  const setup = resolveDashboardSetup(settings)
  if (!setup || !pluginModule(setup.template)?.mappingByPage) return null
  return new Set<string>([...setup.modules, ...setup.subpages])
}

/** Another template has no hybrid mode; a setup that carries it over (a template change, a preset) reads as Live. */
export function dashboardDataMode(setup: Pick<DashboardSetup, 'template' | 'mode'>): DashboardMode {
  // A plug-in template without sample data is Live only: Demo would show another site's figures
  if (pluginModule(setup.template)?.demoData === false) return 'live'
  return setup.mode === 'hybrid' && !offersHybrid(setup.template) ? 'live' : setup.mode
}

export const DASHBOARD_INPUTS = {
  energyTotal: { label: 'Energy total', mapping: 'finLivePoints', defaultKey: 'current_month' },
  energyHistory: { label: 'Energy history', mapping: 'finEndpoints', defaultKey: 'Hourly_Energy_Consumption_his' },
} as const

export type DashboardInputId = keyof typeof DASHBOARD_INPUTS

export interface DashboardSetup {
  version: 1
  template: DashboardTemplate
  mode: DashboardMode
  /** Preset selected when this project applied its layout. */
  appliedPresetId?: string
  modules?: Partial<Record<DashboardModuleId, boolean>>
  subpages?: Record<string, boolean>
  lockedPages?: string[]
  kpis?: Record<string, boolean>
  pageNames?: Record<string, string>
  pageOrder?: string[]
  kpiNames?: Record<string, string>
  kpiOrder?: string[]
  startModule?: DashboardModuleId
  startSubpage?: string
  bindings?: Partial<Record<DashboardInputId, string>>
  /** Data Mapping's own keys shown as extra readings: the page each is on ('datacentre', 'datacentre.power') and its name there */
  extras?: Record<string, { page: string; name?: string }>
  /** A plug-in template's Alarm Center (PluginModule.alarmCenter): its own menu entry ('menu', the default) or a subpage of the module */
  alarmCenterPlace?: 'menu' | 'module'
}

/** Where the template's Alarm Center is; undefined: the template has none of its own */
export function alarmCenterPlace(setup: Pick<DashboardSetup, 'template' | 'alarmCenterPlace'> | undefined): 'menu' | 'module' | undefined {
  if (!pluginModule(setup?.template)?.alarmCenter) return undefined
  return setup?.alarmCenterPlace === 'module' ? 'module' : 'menu'
}

/** The template's Alarm Center moved to the menu or into its module. It stays on, or off, and locked or not, as it was. */
export function moveAlarmCenter(settings: ProjectApiSettings, setup: DashboardSetup, place: 'menu' | 'module'): DashboardSetup {
  const plugin = pluginModule(setup.template)
  const from = alarmCenterPlace(setup)
  if (!plugin?.alarmCenter || !from || from === place) return setup
  const key = `${plugin.id}.${plugin.alarmCenter}`
  const choices = dashboardPageChoices(settings, setup)
  const on = from === 'menu' ? choices.modules.includes('alarm-center') : choices.subpages.includes(key)
  const locked = isDashboardPageLocked(setup, from === 'menu' ? 'alarm-center' : key)
  const lockedPages = (setup.lockedPages ?? []).filter(id => id !== 'alarm-center' && id !== key)
  if (locked) lockedPages.push(place === 'menu' ? 'alarm-center' : key)
  return {
    ...setup,
    alarmCenterPlace: place,
    lockedPages: lockedPages.length ? lockedPages : undefined,
    ...(place === 'menu' ? { modules: { ...setup.modules, 'alarm-center': on } } : { subpages: { ...setup.subpages, [key]: on } }),
  }
}

/** The live keys a project added in Data Mapping that no dashboard card reads (its boards and meters have their own pages) */
export function extraReadingKeys(settings: ProjectApiSettings): string[] {
  const boards = new Set((settings.finPowerBoards ?? []).map(board => board.liveKey))
  return bindingKeys(settings, 'finLivePoints').filter(key =>
    !catalogEntry('live', key) && !boards.has(key) && !/^(board|meter)_/.test(key) && !key.startsWith('_'))
}

/** 'hall_1_temp' reads "Hall 1 temp" until it is given a name */
export const extraReadingLabel = (key: string) => {
  const words = key.replace(/_+/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function defaultDashboardSetup(template: DashboardTemplate = 'neutral'): DashboardSetup {
  return { version: 1, template, mode: 'live' }
}

function selectedDashboardModules(setup: DashboardSetup): DashboardModuleId[] {
  return DASHBOARD_MODULES.filter(module => {
    const override = setup.modules?.[module.id]
    if (module.tier === 'core') return true
    if (isDashboardPageLocked(setup, module.id)) return false
    if (typeof override === 'boolean') return override
    const plugin = pluginModule(setup.template)
    if (plugin) return (module.id as string) === plugin.id || plugin.pages?.on.includes(module.id) === true
    if (setup.template === 'medical') return module.medicalDefault === true
    return (setup.template === 'adnoc' || setup.template === 'marsa') && module.standardDefault === true
  }).map(module => module.id)
}

export function dashboardModuleAvailable(
  id: DashboardModuleId,
  setup: Pick<DashboardSetup, 'template' | 'mode'>,
): boolean {
  if (!dashboardModuleListed(id, setup.template)) return false
  return id !== 'exec' || (setup.template === 'medical' && setup.mode !== 'live')
}

/** A plug-in module belongs to its own template: no other one lists it, Custom included. */
export function dashboardModuleListed(id: DashboardModuleId, template: DashboardTemplate | undefined): boolean {
  // as string: with no plug-in left in the registry, a module id and a template have no value in common
  return !pluginModule(id) || (id as string) === template
}

export function enabledDashboardModules(setup: DashboardSetup): DashboardModuleId[] {
  return selectedDashboardModules(setup).filter(id => dashboardModuleAvailable(id, setup))
}

function canOpenFirst(module: DashboardModuleId, sidebar: DashboardModuleId[]): boolean {
  return sidebar.includes(module) || DASHBOARD_MODULES.some(page => page.id === module && page.tool)
}

const subpageIds = new Set(DASHBOARD_MODULES.flatMap(module =>
  module.subpages.map(page => `${module.id}.${page.id}`)))
const pageIds = new Set([...DASHBOARD_MODULES.map(module => module.id), ...subpageIds])
const lockablePageIds = new Set<string>([
  ...DASHBOARD_MODULES.filter(module => module.tier !== 'core' && !module.tool).map(module => module.id),
  ...subpageIds,
])

export function isDashboardPageLocked(setup: DashboardSetup | undefined, id: string) {
  return lockablePageIds.has(id) && Array.isArray(setup?.lockedPages) && setup.lockedPages.includes(id)
}

const itemScopes = new Map<string, { module: DashboardModuleId; subpage?: string; parentWidget?: string }>([
  ...DASHBOARD_KPIS.flatMap(({ module, subpage, parentWidget, cards }) => cards.map(card =>
    [card.id, { module, subpage: card.subpage ?? subpage, parentWidget }] as const)),
  ...DASHBOARD_WIDGETS.flatMap(({ module, subpage, widgets }) => widgets.map(widget =>
    [widget.id, { module, subpage }] as const)),
])
const kpiIds = new Set(itemScopes.keys())

export function disabledDashboardItemParent(id: string, pages: { modules: readonly DashboardModuleId[]; subpages: readonly string[]; alarmCenterInMenu?: string },
  choices: DashboardSetup['kpis']) {
  const scope = itemScopes.get(id)
  if (!scope) return undefined
  const subpage = scope.subpage && `${scope.module}.${scope.subpage}`
  // a plug-in's Alarm Center in the menu: its widgets go with the Alarm Center page
  if (subpage && subpage === pages.alarmCenterInMenu) {
    if (!pages.modules.includes('alarm-center')) return 'alarm-center'
  } else {
    if (!pages.modules.includes(scope.module)) return scope.module
    if (subpage && !pages.subpages.includes(subpage)) return subpage
  }
  if (scope.parentWidget && choices?.[scope.parentWidget] === false) return scope.parentWidget
  return undefined
}

export function dashboardKpiGroups(
  module: DashboardModuleId,
  setup: Pick<DashboardSetup, 'template' | 'mode' | 'alarmCenterPlace'> & { adnoc: boolean },
  fullCatalog = setup.template === 'neutral',
) {
  const profile = setup.adnoc ? 'adnoc'
    : setup.template === 'medical' ? (setup.mode === 'live' ? 'medicalLive' : 'medicalDemo')
    : 'standard'
  // Live + Demo offers the cards of both Medical dashboards
  const hybrid = profile === 'medicalDemo' && setup.mode === 'hybrid'
  const matches = (list: readonly string[]) => list.includes(profile) || (hybrid && list.includes('medicalLive'))
  const available = ({ profiles, mode }: DashboardKpiAvailability) =>
    (!mode || mode === (setup.mode === 'hybrid' ? 'demo' : setup.mode)) && (!profiles || matches(profiles))
  const availableCard = (card: DashboardKpiAvailability & { optInLive?: boolean }) =>
    available(card) && (!card.optInLive || setup.mode === 'live' || profile === 'medicalDemo')
  const profileLabels = {
    standard: [DASHBOARD_TEMPLATES.neutral, DASHBOARD_TEMPLATES.marsa],
    adnoc: [DASHBOARD_TEMPLATES.adnoc],
    medicalLive: ['Medical Live'],
    medicalDemo: ['Medical Demo'],
  }
  const requirement = (item: DashboardKpiAvailability) => {
    if (!fullCatalog || available(item)) return undefined
    if (item.profiles) {
      const labels = item.profiles.flatMap(value => profileLabels[value])
      const primary = labels.slice(0, -1).join(', ')
      return `Available in ${primary ? `${primary} or ` : ''}${labels[labels.length - 1]}.`
    }
    return item.mode === 'demo' ? 'Available in Demo mode.' : 'Available in Live mode.'
  }

  return templateContent(DASHBOARD_KPIS, module, setup.template, alarmCenterPlace(setup))
    .filter(group => fullCatalog || available(group))
    .map(group => ({
      ...group,
      availability: requirement(group),
      cards: group.cards
        .filter(card => fullCatalog || availableCard(card))
        .map(card => ({
          ...card,
          supported: available(group) && availableCard(card),
          optIn: (card.optInLive === true && setup.mode === 'live') ||
            (card.optInProfiles !== undefined && matches(card.optInProfiles)),
          availability: requirement(card) ?? (card.optInLive && (!available(group) || !availableCard(card))
            ? 'Available in Medical Demo and Live projects with Energy Waste.' : card.availability),
        })),
    }))
    .filter(group => group.cards.length > 0)
}

export function adnocDashboard(settings: ProjectApiSettings): boolean {
  const template = supportedSetup(settings.dashboard) ? settings.dashboard.template : undefined
  if (template === 'adnoc') return true
  if (template === 'medical' || template === 'marsa' || pluginModule(template)) return false
  return settings.dashboardSampleData === 'adnoc' ||
    (template === 'neutral' && finPointLabelsEnabled({ apiSettings: settings }))
}

export function orderedItems<T>(items: readonly T[], order: readonly string[] | undefined, key: (item: T) => string): T[] {
  const positions = new Map(order?.map((id, index) => [id, index]))
  return [...items].sort((a, b) => (positions.get(key(a)) ?? Infinity) - (positions.get(key(b)) ?? Infinity))
}

function availableSubpages(settings: ProjectApiSettings, modules: DashboardModuleId[], includeUnavailable: boolean) {
  const hospital = hospitalHvacEnabled({ apiSettings: settings })
  const adnoc = adnocDashboard(settings)
  return DASHBOARD_MODULES.filter(module => modules.includes(module.id)).flatMap(module =>
    module.subpages.filter(page => includeUnavailable || ((!page.hospitalOnly || hospital) && (!page.excludeAdnoc || !adnoc)))
      .map(page => `${module.id}.${page.id}`))
}

/** A subpage is on unless it is switched off, or its plug-in template leaves it off until it is ticked. */
function subpageOn(setup: DashboardSetup, id: string): boolean {
  return setup.subpages?.[id] ?? !pluginModule(setup.template)?.pages?.off.includes(id)
}

/** The Custom editor can select pages for presets even when the active project cannot open them. */
export function dashboardPageChoices(settings: ProjectApiSettings, setup: DashboardSetup, includeUnavailable = false) {
  let modules = includeUnavailable ? selectedDashboardModules(setup) : enabledDashboardModules(setup)
  let allowedSubpages = availableSubpages(settings, modules, includeUnavailable)
  let lockedModules = DASHBOARD_MODULES.filter(module => isDashboardPageLocked(setup, module.id) &&
    (includeUnavailable || dashboardModuleAvailable(module.id, setup))).map(module => module.id)
  // The template's own Alarm Center is in one place only: the menu entry, or its module's subpage
  const place = alarmCenterPlace(setup)
  const plugin = pluginModule(setup.template)
  const ownCentre = place && `${plugin?.id}.${plugin?.alarmCenter}`
  if (place === 'menu') allowedSubpages = allowedSubpages.filter(id => id !== ownCentre)
  if (place === 'module') {
    modules = modules.filter(id => id !== 'alarm-center')
    lockedModules = lockedModules.filter(id => id !== 'alarm-center')
  }
  const subpages = allowedSubpages.filter(id => subpageOn(setup, id) && !isDashboardPageLocked(setup, id))
  const lockedPages = [...lockedModules, ...allowedSubpages.filter(id => isDashboardPageLocked(setup, id))]
  return { modules, subpages, lockedPages, alarmCenterInMenu: place === 'menu' ? ownCentre : undefined }
}

// A choice for an id this build does not have (a removed module) is ignored, as its saved name and order are
function validVisibility(choices: Record<string, boolean> | undefined) {
  return choices === undefined || (choices && typeof choices === 'object' && !Array.isArray(choices) &&
    Object.values(choices).every(enabled => typeof enabled === 'boolean'))
}

function supportedSetup(setup: DashboardSetup | undefined): setup is DashboardSetup {
  return setup?.version === 1 && Object.prototype.hasOwnProperty.call(DASHBOARD_TEMPLATES, setup.template) &&
    (setup.mode === 'live' || setup.mode === 'demo' || setup.mode === 'hybrid')
}

export const DASHBOARD_NAME_LENGTH = 64

function resolveNames(choices: Record<string, string> | undefined, ids: Set<string>) {
  return Object.fromEntries(Object.entries(choices ?? {}).flatMap(([id, name]) =>
    ids.has(id) && typeof name === 'string' && name.trim()
      ? [[id, name.trim().slice(0, DASHBOARD_NAME_LENGTH)]] : []))
}

function resolveOrder(order: string[] | undefined, ids: Set<string>) {
  return Array.isArray(order) ? [...new Set(order.filter(id => ids.has(id)))] : []
}

export function dashboardSetupProblem(settings: ProjectApiSettings): string | null {
  const setup = settings.dashboard
  if (setup === undefined) return null
  // A template this build does not have (a removed module) keeps the existing project path and can be saved
  if (setup?.version === 1 && typeof setup.template === 'string' &&
    !Object.prototype.hasOwnProperty.call(DASHBOARD_TEMPLATES, setup.template) &&
    (setup.mode === 'live' || setup.mode === 'demo' || setup.mode === 'hybrid')) return null
  if (!supportedSetup(setup)) return 'Choose a supported dashboard template and data mode.'
  if (setup.modules !== undefined && (!setup.modules || typeof setup.modules !== 'object' || Array.isArray(setup.modules))) {
    return 'Dashboard Setup needs a valid set of page choices.'
  }
  for (const [id, enabled] of Object.entries(setup.modules ?? {})) {
    const module = DASHBOARD_MODULES.find(module => module.id === id)
    if (typeof enabled !== 'boolean' || (module?.tier === 'core' && !enabled)) {
      return `Dashboard Setup cannot change the ${id} module.`
    }
  }
  if (!validVisibility(setup.subpages)) return 'Dashboard Setup needs valid subpage choices.'
  if (setup.lockedPages !== undefined && (!Array.isArray(setup.lockedPages) ||
    setup.lockedPages.some(id => !lockablePageIds.has(id)))) return 'Dashboard Setup needs valid add-on choices.'
  if (!validVisibility(setup.kpis)) return 'Dashboard Setup needs valid KPI and widget choices.'
  if (setup.alarmCenterPlace !== undefined && setup.alarmCenterPlace !== 'menu' && setup.alarmCenterPlace !== 'module') {
    return 'Choose where the Alarm Center is shown.'
  }
  // Validate saved choices even when a different mode cannot open them today.
  const modules = selectedDashboardModules(setup)
  const removedStart = setup.startModule !== undefined && !DASHBOARD_MODULES.some(page => page.id === setup.startModule)
  if (setup.startModule && !removedStart && !canOpenFirst(setup.startModule, modules)) {
    return 'Choose an enabled page to open first.'
  }
  if (setup.startSubpage !== undefined && !removedStart &&
    !dashboardPageChoices(settings, setup).subpages.includes(`${setup.startModule}.${setup.startSubpage}`)) {
    return 'Choose an enabled subpage to open first.'
  }
  return null
}

export function dashboardBindingProblem(settings: ProjectApiSettings): string | null {
  const setup = settings.dashboard
  if (!supportedSetup(setup)) return null
  if (setup.bindings !== undefined && (!setup.bindings || typeof setup.bindings !== 'object' || Array.isArray(setup.bindings))) {
    return 'Choose valid Energy inputs in Data Mapping.'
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
  const pages = dashboardPageChoices(settings, setup)
  const { modules, subpages, lockedPages } = pages
  const startModule = setup.startModule && canOpenFirst(setup.startModule, modules) ? setup.startModule : 'overview'
  const startSubpage = subpages.includes(`${startModule}.${setup.startSubpage}`) ? setup.startSubpage : undefined
  const hiddenKpis: string[] = []
  const enabledKpis: string[] = []
  for (const id of kpiIds) {
    const choice = setup.kpis?.[id]
    if (choice === false || disabledDashboardItemParent(id, pages, setup.kpis)) hiddenKpis.push(id)
    else if (choice === true) enabledKpis.push(id)
  }
  const adnoc = adnocDashboard(settings)
  const liveEnergyWasteKpis = setup.mode === 'live' && !adnoc && modules.includes('energy')
    ? OPTIONAL_ENERGY_WASTE_KPIS.filter(card => enabledKpis.includes(card.id))
    : []
  const bindings: DashboardSetup['bindings'] = {}
  for (const id of Object.keys(DASHBOARD_INPUTS) as DashboardInputId[]) {
    const key = setup.bindings?.[id]
    if (key && bindingKeys(settings, DASHBOARD_INPUTS[id].mapping).includes(key)) bindings[id] = key
  }
  const shownPages = new Set<string>([...modules, ...subpages])
  const extras = extraReadingKeys(settings).flatMap(key => {
    const extra = setup.extras?.[key]
    if (!extra || typeof extra.page !== 'string' || !shownPages.has(extra.page)) return []
    const name = typeof extra.name === 'string' ? extra.name.trim().slice(0, DASHBOARD_NAME_LENGTH) : ''
    return [{ key, page: extra.page, name: name || extraReadingLabel(key) }]
  })
  return {
    template: setup.template,
    mode: dashboardDataMode(setup),
    modules,
    subpages,
    lockedPages,
    startModule,
    startSubpage,
    adnoc,
    pageNames: resolveNames(setup.pageNames, pageIds),
    pageOrder: resolveOrder(setup.pageOrder, pageIds),
    kpiNames: resolveNames(setup.kpiNames, kpiIds),
    kpiOrder: resolveOrder(setup.kpiOrder, kpiIds),
    hiddenKpis,
    enabledKpis,
    liveEnergyWasteKpis,
    bindings,
    extras,
    alarmCenterPlace: alarmCenterPlace(setup),
    /* what disabledDashboardItemParent needs to place the Alarm Center's widgets */
    alarmCenterInMenu: pages.alarmCenterInMenu,
    hasLiveSource: typeof settings.finProjectName === 'string' && !!settings.finProjectName.trim(),
  }
}
