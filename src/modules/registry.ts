// Plug-in dashboard modules. Each has its own template: its page is listed in Dashboard Setup, and its
// scripts load, only on a project that uses that template. This file is the one place the core names them.
// To remove a module: delete src/modules/<id>, static/dashboard/modules/<id> and its test in spec/, drop its
// import below and take it out of MODULES.
import { datacentreModule } from './datacentre/catalog'

const MODULES = [datacentreModule] as const

export type PluginModuleId = (typeof MODULES)[number]['id']

interface PluginGroup {
  label: string
  /** The subpage these are on: switched off with it */
  subpage?: string
}

/** input: the Data Mapping key that Map inputs opens. A card without one is counted by EKO itself. */
export type PluginKpiGroup = PluginGroup & { cards: readonly { id: string; label: string; input?: string; availability?: string }[] }
export type PluginWidgetGroup = PluginGroup & { widgets: readonly { id: string; label: string }[] }

export interface PluginModule {
  /** Also the id of its template and of its menu entry */
  id: string
  /** The name of the template and of the page in Dashboard Setup */
  label: string
  availability: string
  /** Loaded in this order, before the dashboard starts */
  scripts: readonly string[]
  /** false: the module has no sample data yet, so its template offers Live only */
  demoData: boolean
  /** true: its template also offers Live + Demo */
  hybrid?: boolean
  /** true: Data Mapping lists only the readings that a page switched on in its setup shows */
  mappingByPage?: boolean
  /** Its page's KPI cards and widgets in Dashboard Setup */
  kpis?: readonly PluginKpiGroup[]
  widgets?: readonly PluginWidgetGroup[]
  /** The cards and widgets of its Overview: its template lists these under Overview in place of the standard ones */
  overview?: { kpis: readonly PluginKpiGroup[]; widgets: readonly PluginWidgetGroup[] }
  /** The subpage that is its Alarm Center. Dashboard Setup can show it inside the module, or in place of the Alarm Center page
      as its own menu entry (DashboardSetup.alarmCenterPlace) */
  alarmCenter?: string
  /** Its pages under its menu entry, each with its own switch in Dashboard Setup (ids as in its nav "subs") */
  subpages: readonly { id: string; label: string }[]
  /** The dashboard's own pages its template has ticked at the start, and the subpages of any page it leaves unticked
      ('systems.hvac'). The project's own choice comes first; the others stay tickable. */
  pages?: { on: readonly string[]; off: readonly string[] }
}

export const PLUGIN_MODULES: readonly (PluginModule & { id: PluginModuleId })[] = MODULES

export const PLUGIN_TEMPLATES = Object.fromEntries(
  PLUGIN_MODULES.map(module => [module.id, module.label])) as Record<PluginModuleId, string>

/** The plug-in with this module or template id, if there is one */
export function pluginModule(id: string | undefined) {
  return PLUGIN_MODULES.find(module => module.id === id)
}
