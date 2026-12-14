import { PLUGIN_MODULES } from '../../modules/registry'
import type { DashboardModuleId } from './contracts'
import { OPTIONAL_ENERGY_WASTE_KPIS } from './energyKpis'
import { SYSTEMS_VIEWS } from './systemsViews'

interface DashboardSubpage {
  id: string
  label: string
  hospitalOnly?: boolean
  excludeAdnoc?: boolean
}

interface DashboardModule {
  id: DashboardModuleId
  label: string
  tier: 'core' | 'add-on'
  medicalDefault?: boolean
  standardDefault?: boolean
  tool?: boolean
  availability?: string
  subpages: readonly DashboardSubpage[]
}

export const DASHBOARD_MODULES: readonly DashboardModule[] = [
  { id: 'overview', label: 'Overview', tier: 'core', subpages: [] },
  ...PLUGIN_MODULES.map(({ id, label, availability, subpages }) =>
    ({ id, label, availability, tier: 'add-on' as const, subpages })),
  { id: 'alarm-center', label: 'Alarm Center', tier: 'add-on',
    availability: 'One list of every alarm for the project. Off by default; not part of the Medical preset.', subpages: [] },
  { id: 'exec', label: 'Executive Summary', tier: 'add-on', medicalDefault: true,
    availability: 'Appears in the sidebar in Medical Demo for the Executive and Facility Manager roles.', subpages: [] },
  { id: 'systems', label: 'Systems', tier: 'add-on', medicalDefault: true, standardDefault: true, subpages: [
    ...SYSTEMS_VIEWS,
    { id: 'other', label: 'Other Systems' },
    { id: 'data', label: 'Data Health' },
    { id: 'twin', label: 'Schematic', hospitalOnly: true },
  ] },
  { id: 'energy', label: 'Energy', tier: 'add-on', medicalDefault: true, standardDefault: true, subpages: [
    { id: 'power', label: 'Consumption' },
    { id: 'anom', label: 'Anomalies' },
    { id: 'bench', label: 'System Benchmark' },
    { id: 'fcst', label: 'Forecasting' },
  ] },
  { id: 'utilities', label: 'Utilities', tier: 'add-on', standardDefault: true, subpages: [
    { id: 'water', label: 'Water' }, { id: 'gas', label: 'Gas', excludeAdnoc: true },
  ] },
  { id: 'assets', label: 'Assets', tier: 'add-on', medicalDefault: true, standardDefault: true, subpages: [
    { id: 'reg', label: 'Asset Register' },
  ] },
  { id: 'spaces', label: 'Spaces', tier: 'add-on', medicalDefault: true, standardDefault: true, subpages: [
    { id: 'heat', label: 'Heat Map' }, { id: 'occ', label: 'Occupancy' },
  ] },
  { id: 'esg', label: 'ESG', tier: 'add-on', medicalDefault: true, subpages: [
    { id: 'tva', label: 'Target vs Actual' },
    { id: 'nz', label: 'Net-Zero Pathway' },
    { id: 'bills', label: 'Utility Bills' },
    { id: 'ieq', label: 'Indoor Environmental Quality' },
    { id: 'rep', label: 'Reporting' },
  ] },
  { id: 'maintenance', label: 'Maintenance', tier: 'add-on', medicalDefault: true, subpages: [] },
  { id: 'security', label: 'Security & Life Safety', tier: 'add-on', medicalDefault: true, subpages: [
    { id: 'cams', label: 'Cameras' },
    { id: 'access', label: 'Access Control' },
    { id: 'intr', label: 'Intrusion & Perimeter' },
    { id: 'fire', label: 'Fire & Life Safety' },
    { id: 'power', label: 'Emergency Power' },
    { id: 'evac', label: 'Evacuation' },
    { id: 'nurse', label: 'Nurse Call' },
    { id: 'health', label: 'Security Health' },
  ] },
  { id: 'reports', label: 'Reports', tier: 'add-on', tool: true,
    availability: 'Available from the top bar. Enable the sidebar shortcut here.', subpages: [] },
  { id: 'notifications', label: 'Notifications', tier: 'add-on', tool: true,
    availability: 'Available from the top bar. Enable the sidebar shortcut here.', subpages: [] },
]

type DashboardKpiProfile = 'standard' | 'adnoc' | 'medicalLive' | 'medicalDemo'

export interface DashboardKpiAvailability {
  profiles?: readonly DashboardKpiProfile[]
  mode?: 'live' | 'demo'
}

interface DashboardWidget {
  id: string
  label: string
  excludeAdnoc?: boolean
  adnocOnly?: boolean
  fixedPosition?: boolean
  availability?: string
}

interface DashboardContentPage {
  module: DashboardModuleId
  subpage?: string
  /** A plug-in's own list for a page of the dashboard: only its template shows it */
  template?: string
}

/** The page itself, as against one of its subpages */
export const MAIN_PAGE = '#page'

/** The subpage of a page that a KPI card or widget is on (the card's own, else its group's), or MAIN_PAGE. A subpage the page does
    not list (a plug-in's Alarm Center shown as its own page) counts as the page itself. */
export function contentSubpage(page: { subpages: readonly { id: string }[] }, group: { subpage?: string }, item?: { subpage?: string }): string {
  const id = item?.subpage ?? group.subpage
  return id && page.subpages.some(sub => sub.id === id) ? id : MAIN_PAGE
}

/** A page's KPI or widget groups with only the items of one subpage (or of MAIN_PAGE); '' keeps them all. Groups left empty go. */
export function groupsOnSubpage<G extends { subpage?: string }, I extends object>(page: { subpages: readonly { id: string }[] },
  groups: readonly G[], items: (group: G) => readonly I[], subpage: string, withItems: (group: G, items: I[]) => G): G[] {
  if (!subpage) return [...groups]
  return groups.map(group => withItems(group, items(group).filter(item => contentSubpage(page, group, item as { subpage?: string }) === subpage)))
    .filter(group => items(group).length > 0)
}

/** A page's groups for one template. A plug-in template with its own Overview lists that in place of the standard one, which it does not draw.
    A plug-in's Alarm Center in the menu (alarmCenterPlace 'menu', the default) lists its groups under the Alarm Center page. */
export function templateContent<G extends DashboardContentPage>(groups: readonly G[], module: DashboardModuleId, template: string | undefined,
  alarmCenterPlace?: 'menu' | 'module'): G[] {
  const plugin = PLUGIN_MODULES.find(item => item.id === template)
  const own = module === 'overview' && !!plugin?.overview
  const moved = plugin?.alarmCenter && alarmCenterPlace !== 'module' ? plugin.alarmCenter : undefined
  return groups.filter(group => moved && group.module === plugin?.id && group.subpage === moved ? module === 'alarm-center'
    : group.module === module && (own ? group.template === template : !group.template))
}

interface DashboardWidgetGroup extends DashboardContentPage {
  label: string
  widgets: readonly DashboardWidget[]
}

export const DASHBOARD_WIDGETS: readonly DashboardWidgetGroup[] = [
  ...PLUGIN_MODULES.flatMap(module => (module.widgets ?? []).map(group => ({ module: module.id, ...group }))),
  ...PLUGIN_MODULES.flatMap(module => (module.overview?.widgets ?? []).map(group => ({ module: 'overview' as const, template: module.id, ...group }))),
  { module: 'overview', label: 'Overview', widgets: [
    { id: 'widget.overview.alarmsPanelT', label: 'Alarm List' },
    { id: 'widget.overview.alarmsBySys', label: 'Alarms by System' },
  ] },
  { module: 'systems', label: 'Systems Alarms', widgets: [
    { id: 'widget.systems.alarms', label: 'Active Systems Alarms' },
  ] },
  { module: 'energy', label: 'Energy Overview', widgets: [
    { id: 'widget.energy.optimization', label: 'Optimization and Action for Energy Saving', fixedPosition: true },
    { id: 'widget.energy.saving', label: 'Energy Saving Breakdown', adnocOnly: true, fixedPosition: true },
  ] },
  { module: 'energy', subpage: 'power', label: 'Consumption', widgets: [
    { id: 'widget.power.share', label: 'Distribution Board Share' },
    { id: 'widget.power.trend', label: 'Energy Trend' },
    { id: 'widget.power.boards', label: 'Distribution Boards' },
    { id: 'widget.power.peak', label: 'Peak Demand Trend', excludeAdnoc: true },
  ] },
  { module: 'energy', subpage: 'power', label: 'Consumption · Measurement and Verification', widgets: [
    { id: 'widget.power.baseline', label: 'Baseline vs Actual' },
    { id: 'widget.power.meters', label: 'Meter Status' },
  ] },
  { module: 'assets', label: 'Equipment Analytics', widgets: [
    { id: 'widget.asset.history', label: 'Equipment History', availability: 'Includes Actual vs Setpoint when both series are available.' },
  ] },
  { module: 'spaces', subpage: 'heat', label: 'Heat Map', widgets: [
    { id: 'widget.heat.ranking', label: 'Ranking and Rooms' },
    { id: 'widget.heat.layers', label: 'Heat Map Layers' },
    { id: 'widget.heat.details', label: 'Selected Zone or Room' },
    { id: 'widget.heat.playback', label: 'Heat Map Playback', fixedPosition: true },
  ] },
  { module: 'energy', subpage: 'bench', label: 'System Benchmark', widgets: [
    { id: 'widget.benchBySys', label: "By System", fixedPosition: true },
    { id: 'widget.ep.bn.tableT', label: "Systems against design" },
    { id: 'widget.ep.bn.chartT', label: "Actual against design" },
    { id: 'widget.bn.provT', label: "Provenance" },
  ] },
  { module: 'energy', subpage: 'fcst', label: 'Forecasting', widgets: [
    { id: 'widget.fcstNext7', label: "NEXT 7 DAYS · kWh / DAY", fixedPosition: true },
    { id: 'widget.ep.fc.mainT', label: "This month and the next 60 days" },
    { id: 'widget.ep.fc.sysT', label: "Forecast by System" },
    { id: 'widget.ep.fc.trustT', label: "Can we trust it?" },
    { id: 'widget.ep.why.T', label: "Why over budget", fixedPosition: true },
  ] },
  { module: 'systems', subpage: 'data', label: 'Data Health', widgets: [
    { id: 'widget.p2.d.intT', label: "Integrations" },
  ] },
  { module: 'spaces', subpage: 'occ', label: 'Occupancy', widgets: [
    { id: 'widget.p2.oc.carpetT', label: "Hour by day", fixedPosition: true },
    { id: 'widget.p2.oc.scT', label: 'Utilisation and Peak Occupancy', fixedPosition: true },
    { id: 'widget.p2.oc.worstT', label: 'Least Used Rooms', fixedPosition: true },
    { id: 'widget.p2.oc.bestT', label: "Busiest rooms", fixedPosition: true },
    { id: 'widget.occ.planT', label: "Occupancy Floor Plan", fixedPosition: true },
    { id: 'widget.occ.roomsT', label: "Room Occupancy by Hour", fixedPosition: true },
    { id: 'widget.occ.deptT', label: "Space use by department, the last 7 days", fixedPosition: true },
    { id: 'widget.occ.underT', label: "Under-used spaces", fixedPosition: true },
    { id: 'widget.occ.allT', label: "Every room, the last 7 days", fixedPosition: true },
    { id: 'widget.occ.dayT', label: "The day by the hour", fixedPosition: true },
  ] },
  { module: 'maintenance', label: 'Maintenance', widgets: [
    { id: 'widget.mnt.bl.T', label: "Work order backlog", fixedPosition: true },
    { id: 'widget.mnt.pm.T', label: "PM compliance by system", fixedPosition: true },
    { id: 'widget.mnt.ver.T', label: "Verified fix per work order", fixedPosition: true },
    { id: 'widget.mnt.resp.T', label: "Response times by priority", fixedPosition: true },
    { id: 'widget.mnt.fw.T', label: "Faults and their work orders", fixedPosition: true },
    { id: 'widget.mnt.age.T', label: "Backlog by age", fixedPosition: true },
    { id: 'widget.mnt.rel.T', label: "Reliability", fixedPosition: true },
    { id: 'widget.mnt.hl.T', label: "Asset health, lowest first", fixedPosition: true },
    { id: 'widget.mnt.rep.T', label: "Repeat offenders", fixedPosition: true },
    { id: 'widget.mnt.kpi.T', label: "How the numbers are worked out", fixedPosition: true },
  ] },
  { module: 'security', label: 'Security Overview', widgets: [
    { id: 'widget.security.events', label: 'Ranked Security Events' },
  ] },
  { module: 'security', subpage: 'cams', label: 'Cameras', widgets: [
    { id: 'widget.sp.cam.gridT', label: "Cameras", fixedPosition: true },
    { id: 'widget.sp.cam.mapT', label: "Level map", fixedPosition: true },
    { id: 'widget.sp.cam.covT', label: "Coverage", fixedPosition: true },
    { id: 'widget.sp.cam.healthT', label: "Camera health", fixedPosition: true },
  ] },
  { module: 'security', subpage: 'access', label: 'Access Control', widgets: [
    { id: 'widget.p2.cov.T', label: 'Camera Coverage by Door', fixedPosition: true },
    { id: 'widget.sec.acc.recent', label: 'Recent Door Events', fixedPosition: true },
    { id: 'widget.sec.acc.byZone', label: 'Access Events by Zone', fixedPosition: true },
    { id: 'widget.sp.acc.planT', label: "Doors on the plan", fixedPosition: true },
    { id: 'widget.sp.acc.evT', label: "Flagged events", fixedPosition: true },
    { id: 'widget.sp.acc.rdT', label: "Readers", fixedPosition: true },
    { id: 'widget.sp.acc.exT', label: "Exceptions now", fixedPosition: true },
    { id: 'widget.sp.acc.busyT', label: "Busiest entrances", fixedPosition: true },
    { id: 'widget.sp.acc.statesT', label: "Door states", fixedPosition: true },
    { id: 'widget.sp.acc.byDoorT', label: "Events by door, 24 hours", fixedPosition: true },
  ] },
  { module: 'security', subpage: 'fire', label: 'Fire & Life Safety', widgets: [
    { id: 'widget.sec.fire.panels', label: 'Fire Panels', fixedPosition: true },
    { id: 'widget.sec.fire.alarmsT', label: 'Fire Alarms', fixedPosition: true },
    { id: 'widget.sec.fire.isoT', label: 'Fire Isolations', fixedPosition: true },
    { id: 'widget.sp.fi.planT', label: 'Fire Floor Plan', fixedPosition: true },
    { id: 'widget.sp.fi.zonesT', label: "Fire zones", fixedPosition: true },
    { id: 'widget.sp.fi.seqT', label: "Alarm sequence", fixedPosition: true },
    { id: 'widget.sp.fi.ceT', label: "Cause and effect", fixedPosition: true },
    { id: 'widget.sp.fi.fiT', label: "Faults and isolations", fixedPosition: true },
    { id: 'widget.sp.fi.testT', label: "Detector testing", fixedPosition: true },
  ] },
  { module: 'security', subpage: 'power', label: 'Emergency Power', widgets: [
    { id: 'widget.sec.pw.atsT', label: 'Automatic Transfer Switches', fixedPosition: true },
    { id: 'widget.sp.pw.genT', label: "Generator", fixedPosition: true },
    { id: 'widget.sp.pw.upsT', label: "UPS and transfer switch", fixedPosition: true },
    { id: 'widget.sp.pw.testsT', label: "Generator tests", fixedPosition: true },
    { id: 'widget.sp.pw.chainT', label: "The power chain", fixedPosition: true },
  ] },
  { module: 'security', subpage: 'intr', label: 'Intrusion & Perimeter', widgets: [
    { id: 'widget.p2.in.areasT', label: "Areas", fixedPosition: true },
    { id: 'widget.p2.in.bypT', label: "Bypassed inputs", fixedPosition: true },
  ] },
  { module: 'security', subpage: 'health', label: 'Security Health', widgets: [
    { id: 'widget.p2.h.offT', label: "Offline and faulted devices", fixedPosition: true },
    { id: 'widget.p2.h.genT', label: "Generator test history", fixedPosition: true },
    { id: 'widget.p2.h.fireT', label: 'Fire Detector Test History', fixedPosition: true },
    { id: 'widget.p2.h.repT', label: "Scheduled reports", fixedPosition: true },
  ] },
  { module: 'security', subpage: 'evac', label: 'Evacuation', widgets: [
    { id: 'widget.ev.planT', label: "Evacuation Floor Plan", fixedPosition: true },
    { id: 'widget.evac.zoneT', label: "Patients needing assistance", fixedPosition: true },
    { id: 'widget.evac.bedsT', label: "Beds", fixedPosition: true },
    { id: 'widget.evx.asmT', label: "Assumed links the plan still uses", fixedPosition: true },
    { id: 'widget.evac.fzT', label: "Fire zones", fixedPosition: true },
    { id: 'widget.evac.tlT', label: "Event timeline", fixedPosition: true },
  ] },
  { module: 'security', subpage: 'nurse', label: 'Nurse Call', widgets: [
    { id: 'widget.nc.planT2', label: "The dialysis unit", fixedPosition: true },
    { id: 'widget.nc.callsT', label: "Active calls", fixedPosition: true },
    { id: 'widget.nc.last2T', label: "Calls in the last 2 hours", fixedPosition: true },
    { id: 'widget.nc.bayT', label: "Response times by bay, 24 hours", fixedPosition: true },
    { id: 'widget.nc.hourT', label: "Median response by hour", fixedPosition: true },
  ] },
  { module: 'esg', subpage: 'tva', label: 'Target vs Actual', widgets: [
    { id: 'widget.esg.t.tableT', label: "Targets against actuals" },
  ] },
  { module: 'esg', subpage: 'nz', label: 'Net-Zero Pathway', widgets: [
    { id: 'widget.esg.nz.s2', label: "Scope 2", fixedPosition: true },
    { id: 'widget.esg.nz.s1', label: "Scope 1", fixedPosition: true },
    { id: 'widget.esg.nz.contrib', label: "Scope 2 by system" },
    { id: 'widget.esg.nz.gapT', label: "Cost of the gap to the baseline" },
    { id: 'widget.esg.m.T', label: "Reduction measures" },
    { id: 'widget.esg.nz.chartT', label: "Scope 1 and 2 against the pathway" },
  ] },
  { module: 'esg', subpage: 'bills', label: 'Utility Bills', widgets: [
    { id: 'widget.esg.b.ingT', label: "Bill capture", fixedPosition: true },
    { id: 'widget.esg.b.tableT', label: "Bills against meters" },
    { id: 'widget.esg.w.T', label: "Operational waste" },
  ] },
  { module: 'esg', subpage: 'ieq', label: 'Indoor Environmental Quality', widgets: [
    { id: 'widget.esg.ieq.bandsT', label: "Bands in force" },
    { id: 'widget.esg.ieq.oaT', label: "Outdoor air delivery" },
    { id: 'widget.esg.ieq.tableT', label: "Zones, share of occupied hours", fixedPosition: true },
  ] },
  { module: 'esg', subpage: 'rep', label: 'Reporting', widgets: [
    { id: 'widget.esg.r.calT', label: "Submission calendar", fixedPosition: true },
    { id: 'widget.esg.r.packT', label: "Evidence Pack Builder", fixedPosition: true },
    { id: 'widget.esg.r.aiT', label: "Bespoke reports" },
    { id: 'widget.esg.c.T', label: "Credits at risk" },
  ] },
  { module: 'energy', subpage: 'anom', label: 'Anomalies', widgets: [
    { id: 'widget.anomEvidence', label: "Anomaly Evidence" },
    { id: 'widget.anomTod', label: "Time-Of-Day Deviation" },
    { id: 'widget.anomPmuT', label: "PMU Measurements", fixedPosition: true },
  ] },
  { module: 'utilities', label: 'Utility Overview', widgets: [
    { id: 'widget.utilities.alarms', label: 'Active Utility Alarms' },
  ] },
  { module: 'utilities', subpage: 'water', label: 'Water', widgets: [
    { id: 'widget.wtDaily', label: "Daily Water Usage", fixedPosition: true },
    { id: 'widget.waterAlarmsT', label: "Water Alarms", fixedPosition: true },
  ] },
  { module: 'utilities', subpage: 'gas', label: 'Gas', widgets: [
    { id: 'widget.gasDailyT', label: "Daily Gas Consumption", excludeAdnoc: true },
    { id: 'widget.gasBasis', label: "Gas Meter Basis", excludeAdnoc: true },
    { id: 'widget.gasAlarmsT', label: "Gas Alarms", excludeAdnoc: true, fixedPosition: true },
  ] },
]

interface DashboardKpiCard extends DashboardKpiAvailability {
  id: string
  label: string
  subpage?: string
  availability?: string
  optInLive?: boolean
  optInProfiles?: readonly DashboardKpiProfile[]
}

interface DashboardKpiGroup extends DashboardKpiAvailability, DashboardContentPage {
  label: string
  parentWidget?: string
  cards: readonly DashboardKpiCard[]
}

export const DASHBOARD_KPIS: readonly DashboardKpiGroup[] = [
  ...PLUGIN_MODULES.flatMap(module => (module.kpis ?? []).map(group => ({ module: module.id, ...group }))),
  ...PLUGIN_MODULES.flatMap(module => (module.overview?.kpis ?? []).map(group => ({ module: 'overview' as const, template: module.id, ...group }))),
  { module: 'overview', label: 'Site Summary', cards: [
    { id: 'overview.energy', label: "Energy Today" },
    { id: 'overview.facility', label: "Facility Load", profiles: ['medicalLive', 'medicalDemo'] },
    { id: 'overview.water', label: "Water Today" },
    { id: 'overview.gas', label: "Gas Today", profiles: ['standard', 'medicalLive'], optInProfiles: ['medicalLive'] },
    { id: 'overview.comfort', label: "Comfort Energy Index", profiles: ['standard', 'adnoc', 'medicalLive'], optInProfiles: ['medicalLive'] },
    { id: 'overview.iaq', label: "IAQ Index", profiles: ['standard', 'medicalLive', 'medicalDemo'] },
  ] },
  { module: 'energy', label: 'Energy Summary', cards: [
    { id: 'energy.performance', label: "Energy Performance" },
    { id: 'energy.overnight', label: "Overnight Load Deviation" },
    { id: 'energy.hvacShare', label: "HVAC Share of Load", profiles: ['medicalDemo'] },
    { id: 'energy.enDev', label: "Energy Deviation", profiles: ['standard', 'adnoc', 'medicalLive'] },
    { id: 'energy.loadFactor', label: "Load Factor" },
    { id: 'energy.meters', label: "Energy Meters", availability: 'Shown when the project has energy meters.' },
  ] },
  { module: 'energy', label: 'Historical Energy', cards: [
    { id: 'energy.history', label: 'Energy History' },
  ] },
  { module: 'energy', label: 'Energy Waste', profiles: ['standard', 'medicalLive', 'medicalDemo'], cards: [
    ...OPTIONAL_ENERGY_WASTE_KPIS.map(({ id, label }) => ({ id, label, optInLive: true })),
    { id: 'waste.staging', label: "Chiller Staging", profiles: ['medicalDemo'] },
    { id: 'waste.fight', label: "CRAH Units Fighting", profiles: ['medicalDemo'] },
    { id: 'waste.overnight', label: "Overnight / Idle Load", profiles: ['standard', 'medicalLive'] },
    { id: 'waste.epr', label: "HVAC / EPR", profiles: ['standard', 'medicalLive'] },
    { id: 'waste.pf', label: "Power Factor" },
    { id: 'waste.imbalance', label: "Load Imbalance", profiles: ['standard', 'medicalLive'] },
  ] },
  { module: 'energy', label: 'Energy Waste Risk', profiles: ['standard', 'medicalLive', 'medicalDemo'], cards: [
    { id: 'waste.risk', label: 'Energy Waste & Risk from KPIs' },
  ] },
  { module: 'energy', label: 'Energy Waste Totals', profiles: ['standard', 'medicalLive', 'medicalDemo'], cards: [
    { id: 'waste.totalEnergy', label: 'Total Energy Waste' },
    { id: 'waste.totalCost', label: 'Total Cost Impact' },
  ] },
  { module: 'energy', label: 'Energy Saving', profiles: ['adnoc'], cards: [
    { id: 'saving.overnight', label: 'Idle Load Energy Saving' },
    { id: 'saving.epr', label: 'HVAC Energy Saving' },
    { id: 'saving.pf', label: 'Power Factor Energy Saving' },
    { id: 'saving.imbalance', label: 'Load Imbalance Energy Saving' },
  ] },
  { module: 'energy', label: 'Energy Saving Totals', profiles: ['adnoc'], parentWidget: 'widget.energy.saving', cards: [
    { id: 'saving.totalEnergy', label: 'Total Energy Saving' },
    { id: 'saving.totalCost', label: 'Total Cost Impact' },
  ] },
  { module: 'energy', subpage: 'power', label: 'Consumption', cards: [
    { id: 'pwCurrentCons', label: "Current Consumption" },
    { id: 'pwMtd', label: "Current Period Energy" },
    { id: 'pwPrevMonth', label: "Previous Period Energy" },
    { id: 'pwCarbon', label: "Carbon Emission" },
    { id: 'pwPeak', label: "Peak Demand" },
  ] },
  { module: 'energy', subpage: 'bench', label: 'System Benchmark', mode: 'demo', cards: [
    { id: 'benchIntensity', label: "Site Intensity Today", profiles: ['standard', 'adnoc'] },
    { id: 'benchHighest', label: "Highest System", profiles: ['standard', 'adnoc'] },
    { id: 'benchInBand', label: "In Band", profiles: ['standard', 'adnoc'] },
    { id: 'ep.bn.k.actual', label: "Actual, Month To Date", profiles: ['medicalDemo'] },
    { id: 'ep.bn.k.gap', label: "Gap Against Design", profiles: ['medicalDemo'] },
    { id: 'ep.bn.k.over', label: "Systems Over Design", profiles: ['medicalDemo'] },
    { id: 'ep.bn.k.eui', label: "Building EUI", profiles: ['medicalDemo'] },
  ] },
  { module: 'energy', subpage: 'anom', label: 'Anomalies', cards: [
    { id: 'anom.meterEnergy', label: "Meter Consumption Cards" },
  ] },
  { module: 'energy', subpage: 'fcst', label: 'Forecasting', mode: 'demo', cards: [
    { id: 'fcstPeakDay', label: "Forecast Peak Day", profiles: ['standard', 'adnoc'] },
    { id: 'fcstMonthEnd', label: "Month-end Projection" },
    { id: 'fcstBasis', label: "Basis", profiles: ['standard', 'adnoc'] },
    { id: 'ep.fc.k.next', label: "Next Month Forecast", profiles: ['medicalDemo'] },
    { id: 'ep.fc.k.peak', label: "Forecast Peak", profiles: ['medicalDemo'] },
    { id: 'fc.noFcT', label: "Forecast Availability", profiles: ['medicalDemo'] },
  ] },
  { module: 'energy', subpage: 'fcst', label: 'Forecast Fit', profiles: ['medicalDemo'], cards: [
    { id: 'fc.k.cv', label: "CV(RMSE)" },
    { id: 'fc.k.nmbe', label: "NMBE" },
    { id: 'fc.k.r2', label: "R²" },
  ] },
  { module: 'utilities', label: 'Utilities Summary', cards: [
    { id: 'kWaterMeters', label: "Water Meters" },
    { id: 'kWaterConsToday', label: "Water Consumption Today" },
    { id: 'kGasMeters', label: "Gas Meters" },
    { id: 'kGasConsToday', label: "Gas Consumption Today" },
  ] },
  { module: 'utilities', subpage: 'water', label: 'Water', cards: [
    { id: 'wtToday', label: "Consumption Today" },
    { id: 'wtAvg', label: "7-day Average Draw" },
    { id: 'wtTank', label: "Tank Level" },
    { id: 'wtAutonomy', label: "Days Of Autonomy" },
  ] },
  { module: 'utilities', subpage: 'water', label: 'Water Tank and Leaks', cards: [
    { id: 'wtCap', label: "Tank capacity" },
    { id: 'wtVol', label: "Current volume" },
    { id: 'wtRefillFrequency', label: "Refill frequency" },
    { id: 'wtLeakStatus', label: "Current leak status" },
    { id: 'wtLeakEvents', label: "Leakage events (30 days)" },
  ] },
  { module: 'utilities', subpage: 'gas', label: 'Gas', cards: [
    { id: 'kGasToday', label: "Gas Today" },
    { id: 'gasAvg7', label: "7-day Average" },
    { id: 'gasMtd', label: "Month To Date" },
  ] },
  { module: 'assets', label: 'Asset Details', cards: [
    { id: 'asset.predictedDrift', label: "Predicted Drift" },
  ] },
  { module: 'assets', label: 'Assets Summary', cards: [
    { id: 'asRegistered', label: "Assets Registered" },
    { id: 'asWos', label: "Open Work Orders" },
    { id: 'asInAlarm', label: "Assets In Alarm" },
  ] },
  { module: 'spaces', label: 'Spaces Summary', cards: [
    { id: 'spComfort', label: "Comfort Compliance" },
    { id: 'spOccupied', label: "Zones Occupied" },
    { id: 'spIeq', label: "IAQ Index" },
  ] },
  { module: 'spaces', subpage: 'occ', label: 'Occupancy', cards: [
    { id: 'occ.k.now', label: "Current Occupancy" },
    { id: 'occ.k.cap', label: "Occupancy as a Share of Capacity" },
    { id: 'occ.k.peak', label: "Peak Today So Far" },
    { id: 'occ.k.rooms', label: "Rooms In Use" },
  ] },
  { module: 'security', subpage: 'cams', label: 'Cameras', cards: [
    { id: 'sp.cam.online', label: "Camera Online Rate" },
    { id: 'sp.cam.rec', label: "Recording" },
    { id: 'sp.cam.off', label: "Offline Cameras" },
    { id: 'sp.cam.seen', label: "Last seen" },
    { id: 'sec.cam.totalT', label: "Cameras" },
  ] },
  { module: 'security', subpage: 'access', label: 'Access Control', cards: [
    { id: 'sp.acc.ns', label: "Doors not secure" },
    { id: 'sp.acc.rOff', label: "Readers offline" },
    { id: 'sp.acc.today', label: "Events today" },
    { id: 'sec.acc.events', label: "Door events today" },
    { id: 'sec.acc.forced', label: "Forced doors" },
    { id: 'sec.acc.held', label: "Doors held open" },
    { id: 'sec.acc.tail', label: "Tailgating" },
  ] },
  { module: 'security', subpage: 'fire', label: 'Fire & Life Safety', cards: [
    { id: 'sp.fi.active', label: "Active alarms" },
    { id: 'sp.fi.pre', label: "Pre-alarms" },
    { id: 'sp.fi.faults', label: "Faults" },
    { id: 'sp.fi.iso', label: "Isolations" },
    { id: 'sp.fi.devices', label: "Devices" },
  ] },
  { module: 'security', subpage: 'power', label: 'Emergency Power', cards: [
    { id: 'sp.pw.gen', label: "Generator" },
    { id: 'sp.pw.aut', label: "Autonomy" },
    { id: 'sp.pw.xfer', label: "Transfer time" },
    { id: 'sp.pw.fuel', label: "Fuel" },
    { id: 'sp.pw.upsRt', label: "UPS runtime" },
    { id: 'sec.pw.gens', label: "Generators" },
    { id: 'sec.pw.ups', label: "UPS units" },
    { id: 'sec.pw.ats', label: "Transfer switches" },
  ] },
  { module: 'security', subpage: 'evac', label: 'Evacuation', cards: [
    { id: 'evx.ks.out', label: "Everyone out" },
    { id: 'evx.ks.tr', label: "Transfers done" },
    { id: 'evx.ks.crit', label: "Last critical" },
    { id: 'evx.ks.bn', label: "Constraint" },
    { id: 'evx.k.stranded', label: "Stranded" },
    { id: 'evx.ks.asm', label: "At assembly" },
    { id: 'evac.h.beds', label: "Beds" },
    { id: 'evac.h.occ', label: "Occupied" },
    { id: 'evac.h.free', label: "Free" },
    { id: 'evac.h.assist', label: "Needs Assistance" },
  ] },
  { module: 'security', subpage: 'nurse', label: 'Nurse Call', cards: [
    { id: 'nc.h.active', label: "Active Calls" },
    { id: 'nc.h.oldest', label: "Oldest Call" },
    { id: 'nc.h.last2', label: "Calls, Last 2 Hours" },
    { id: 'nc.h.median', label: "Median Response" },
    { id: 'nc.h.slowest', label: "Slowest Answer, 24 Hours" },
  ] },
  { module: 'security', subpage: 'intr', label: 'Intrusion & Perimeter', cards: [
    { id: 'p2.in.armed', label: "Armed" },
    { id: 'p2.in.disarmed', label: "Disarmed" },
    { id: 'p2.in.alarm', label: "In Alarm" },
    { id: 'p2.in.bypassed', label: "Bypassed" },
  ] },
  { module: 'security', subpage: 'health', label: 'Security Health', cards: [
    { id: 'p2.h.off', label: "Offline Devices" },
    { id: 'p2.h.lastFire', label: "Last Detector Test" },
    { id: 'p2.h.lastGen', label: "Last Generator Test" },
  ] },
  { module: 'security', label: 'System Status', cards: [
    { id: 'security.status.fire', label: "Fire", subpage: 'fire' },
    { id: 'security.status.access', label: "Access", subpage: 'access' },
    { id: 'security.status.cctv', label: "CCTV", subpage: 'cams' },
    { id: 'security.status.intrusion', label: "Intrusion", subpage: 'intr' },
    { id: 'security.status.power', label: "Emergency power", subpage: 'power' },
    { id: 'security.status.nurse', label: "Nurse call", subpage: 'nurse' },
  ] },
  { module: 'security', label: 'Response Summary', cards: [
    { id: 'sw.kpi.open', label: "Open events" },
    { id: 'sw.kpi.oldest', label: "Oldest unacknowledged" },
    { id: 'sw.kpi.tta', label: "Time to acknowledge" },
    { id: 'sw.kpi.ttc', label: "Time to clear" },
    { id: 'sw.kpi.off', label: "Devices offline" },
  ] },
  { module: 'systems', subpage: 'hvac', label: 'HVAC & Mechanical', cards: [
    { id: 'systems.hvac.overall-health', label: "Overall Health" },
    { id: 'systems.hvac.air-handling-units', label: "Air Handling Units" },
    { id: 'systems.hvac.rooms-within-humidity-band', label: "Rooms Within Humidity Band" },
    { id: 'systems.hvac.oxygen-line-pressure', label: "Oxygen Line Pressure" },
    { id: 'systems.hvac.chiller-capacity-in-use', label: "Chiller Capacity In Use" },
    { id: 'systems.hvac.hvac-equipment', label: "HVAC Equipment" },
    { id: 'systems.hvac.temperature-deviation-index', label: "Temperature Deviation Index" },
    { id: 'systems.hvac.energy-performance', label: "Energy Performance" },
    { id: 'systems.hvac.comfort-energy-index', label: "Comfort Energy Index" },
  ] },
  { module: 'systems', subpage: 'electrical', label: 'Electrical', cards: [
    { id: 'systems.electrical.overall-health', label: "Overall Health" },
    { id: 'systems.electrical.ups-online', label: "UPS Online" },
    { id: 'systems.electrical.generator-ready', label: "Generator Ready" },
    { id: 'systems.electrical.load-imbalance-index', label: "Load Imbalance Index" },
    { id: 'systems.electrical.design-capacity-in-use', label: "Design Capacity In Use" },
    { id: 'systems.electrical.electrical-equipment', label: "Electrical Equipment" },
    { id: 'systems.electrical.energy-deviation', label: "Energy Deviation" },
    { id: 'systems.electrical.load-factor', label: "Load Factor" },
    { id: 'systems.electrical.peak-demand', label: "Peak Demand" },
  ] },
  { module: 'systems', subpage: 'life', label: 'Life Safety', cards: [
    { id: 'systems.life.overall-health', label: "Overall Health" },
    { id: 'systems.life.smoke-detectors-online', label: "Smoke Detectors Online" },
    { id: 'systems.life.fire-system-health', label: "Fire System Health" },
    { id: 'systems.life.sprinkler-pressure', label: "Sprinkler Pressure" },
    { id: 'systems.life.emergency-lighting', label: "Emergency Lighting" },
    { id: 'systems.life.egress-routes', label: "Egress Routes" },
  ] },
  { module: 'systems', subpage: 'security', label: 'Security', cards: [
    { id: 'systems.security.overall-health', label: "Overall Health" },
    { id: 'systems.security.cameras-online', label: "Cameras Online" },
    { id: 'systems.security.access-control-health', label: "Access Control Health" },
    { id: 'systems.security.badge-read-success', label: "Badge Read Success" },
    { id: 'systems.security.perimeter-integrity', label: "Perimeter Integrity" },
    { id: 'systems.security.forced-held-doors', label: "Forced / Held Doors" },
  ] },
  { module: 'systems', subpage: 'data', label: 'Data Health', cards: [
    { id: 'p2.d.online', label: "Points Online" },
    { id: 'p2.d.stale', label: "Stale" },
    { id: 'p2.d.offline', label: "Offline" },
    { id: 'p2.d.flat', label: "Flatlined · Out Of Range" },
    { id: 'p2.d.never', label: "Never Online" },
  ] },
  { module: 'maintenance', label: 'Work Order & Response KPIs', cards: [
    { id: 'mnt.h.open', label: "Open work orders" },
    { id: 'mnt.h.pm', label: "PM compliance" },
    { id: 'mnt.h.ack', label: "Time to acknowledge" },
    { id: 'mnt.h.rec', label: "Time to recover" },
    { id: 'mnt.h.sla', label: "SLA Met" },
    { id: 'mnt.h.ver', label: "Fixes verified" },
  ] },
  { module: 'exec', label: 'Executive Summary', profiles: ['medicalDemo'], cards: [
    { id: 'x14.energy', label: "Monthly Energy Forecast" },
    { id: 'x14.cost', label: "Monthly Energy Cost" },
    { id: 'x14.peak', label: "Peak demand" },
    { id: 'x14.overdue', label: "Work overdue" },
  ] },
  { module: 'esg', label: 'ESG Overview', cards: [
    { id: 'esg.k.energy', label: "Energy Intensity" },
    { id: 'esg.k.carbon', label: "Carbon Year To Date" },
    { id: 'esg.k.water', label: "Water Intensity" },
    { id: 'esg.k.cov', label: "Data Coverage" },
  ] },
  { module: 'esg', subpage: 'tva', label: 'Target vs Actual', cards: [
    { id: 'esg.t.hOn', label: "On Track" },
    { id: 'esg.t.hOff', label: "Off Track" },
    { id: 'esg.t.hOther', label: "KPIs Without Sufficient Data" },
  ] },
  { module: 'esg', subpage: 'tva', label: 'Target vs Actual Table', parentWidget: 'widget.esg.t.tableT', cards: [
    { id: 'esg.kpi.energyIntensity', label: "Energy intensity" },
    { id: 'esg.kpi.coolingShare', label: "Cooling energy share" },
    { id: 'esg.kpi.oohShare', label: "Out of hours energy share" },
    { id: 'esg.kpi.carbonIntensity', label: "Scope 1 and 2 carbon intensity" },
    { id: 'esg.kpi.waterIntensity', label: "Water intensity" },
    { id: 'esg.kpi.ctWaterIntensity', label: "Cooling tower water intensity" },
    { id: 'esg.kpi.co2InBand', label: "CO2 within band (occupied hours)" },
    { id: 'esg.kpi.tempInBand', label: "Temperature within band (occupied hours)" },
    { id: 'esg.kpi.wasteIntensity', label: "Waste intensity" },
    { id: 'esg.kpi.wasteDiversion', label: "Waste diversion rate" },
  ] },
  { module: 'esg', subpage: 'nz', label: 'Net-Zero Pathway', cards: [
    { id: 'esg.nz.proT', label: "Pathway To Date" },
    { id: 'esg.nz.nzT', label: "Net Zero Year" },
    { id: 'esg.nz.strandT', label: "Stranding Year" },
  ] },
  { module: 'esg', subpage: 'bills', label: 'Utility Bills', cards: [
    { id: 'esg.b.hMatched', label: "Matched Bills" },
    { id: 'esg.b.hVar', label: "Variance Or Estimated" },
    { id: 'esg.b.hMissing', label: "Missing Bills" },
  ] },
  { module: 'esg', subpage: 'rep', label: 'Reporting', cards: [
    { id: 'esg.r.hNext', label: "Next Submission" },
    { id: 'esg.r.hRev', label: "Reviewed" },
    { id: 'esg.r.hSub', label: "Submitted" },
  ] },
]
