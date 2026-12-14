import type { ProjectApiSettings } from '@/types'
import { PLUGIN_MODULES } from '../../modules/registry'
import type { DashboardModuleId } from './contracts'
import { ENERGY_KPI_FIN_INPUTS } from './energyKpis'
import { DASHBOARD_INPUTS, type DashboardInputId } from './setup'

type ProjectSource = 'meters' | 'boards' | 'workOrders' | 'basis' | 'equipment'

export interface KpiDataSource {
  summary: string
  live?: readonly string[]
  history?: readonly string[]
  projectSources?: readonly ProjectSource[]
  bindings?: readonly DashboardInputId[]
}

const hourEnergy = ['Hourly_Energy_Consumption_his'] as const
const waterHistory = ['Hourly_Water_Consumption_his', 'Total_Water_Consumption_his'] as const
const gasHistory = ['Total_Gas_Consumption_his'] as const
const wastePoints = Object.entries(ENERGY_KPI_FIN_INPUTS).flatMap(([id, keys]) =>
  id.startsWith('waste.') && keys?.length === 4 ? [keys[2], keys[3]] : [])
const savingHistory = ['idle', 'hvac', 'pf', 'imbalance'].map(id => `energy_saving_${id}_his`)
const fromWorkOrders: KpiDataSource = {
  summary: 'Uses the project’s work-order feed. Response metrics also depend on alarm and activity history.',
  projectSources: ['workOrders'],
}
const currentLoad: KpiDataSource = {
  summary: 'Uses the live current-consumption point. The dashboard can fall back to the project’s Energy readings.',
  live: ['hourly_energy', 'current_month'],
  history: hourEnergy,
  bindings: ['energyTotal', 'energyHistory'],
}
const waterToday: KpiDataSource = {
  summary: 'Uses the available water history, with a live daily reading where applicable.',
  live: ['total_water'], history: waterHistory,
}
const gasToday: KpiDataSource = {
  summary: 'Uses the live gas reading or consumption calculated from the gas meter history.',
  live: ['total_gas'], history: gasHistory,
}
const peakDemand: KpiDataSource = {
  summary: 'Uses the FIN peak-demand reading and status, with historical demand where available.',
  live: ['peak_demand', 'kpi_peak_demand'], history: ['Peak_Demand_his'],
}
const energyPerformance: KpiDataSource = {
  summary: 'Uses the Energy Performance reading and status. The Energy Summary also shows its history.',
  live: ['energy_performance', 'kpi_energy_performance'],
}

const sources: Readonly<Record<string, KpiDataSource | undefined>> = {
  'overview.energy': { summary: 'Calculated from hourly energy or distribution-board history.', history: hourEnergy, bindings: ['energyHistory'], projectSources: ['boards'] },
  'overview.facility': currentLoad,
  'overview.water': waterToday,
  'overview.gas': gasToday,
  'overview.comfort': { summary: 'Shows the thermal comfort compliance reading.', live: ['comfort_compliance'] },
  'overview.iaq': { summary: 'Uses the project’s indoor air quality reading.', live: ['iaq_index'] },
  'energy.performance': { ...energyPerformance, history: ['Energy_Performance_his'] },
  'energy.history': {
    summary: 'Plots power and energy from hourly history. Carbon uses its mapped history, the history of the live carbon point, or the configured emissions factor.',
    history: [...hourEnergy, 'Carbon_Emissions_his'],
    live: ['carbon'], bindings: ['energyHistory'], projectSources: ['basis'],
  },
  'energy.meters': { summary: 'Counts energy meters and their status from the equipment feed.', projectSources: ['equipment'] },
  'waste.risk': {
    summary: 'Compares each card’s waste with month-to-date energy. The monthly denominator uses the first available configured energy source.',
    live: ['waste_risk_month_energy', 'current_month', ...wastePoints.filter(key => key.startsWith('energy_loss_'))],
    history: hourEnergy, bindings: ['energyTotal', 'energyHistory'],
  },
  'waste.totalEnergy': {
    summary: 'Uses the total waste point when available. Otherwise it adds the individual waste readings.',
    live: ['total_waste_energy', ...wastePoints.filter(key => key.startsWith('energy_loss_'))],
  },
  'waste.totalCost': {
    summary: 'Uses the total cost point when available. Otherwise it adds per-card cost readings or calculates cost from waste energy and the project tariff.',
    live: ['total_waste_cost', ...wastePoints], projectSources: ['basis'],
  },
  'saving.overnight': { summary: 'Uses the idle-load reading and saving history for the selected period.', live: ['after_hours_deviation', 'kpi_after_hours_ratio'], history: [savingHistory[0]] },
  'saving.epr': { summary: 'Uses the HVAC performance reading and saving history for the selected period.', live: ['hvac_epr', 'kpi_hvac_epr'], history: [savingHistory[1]] },
  'saving.pf': { summary: 'Uses the power factor reading and saving history for the selected period.', live: ['power_factor', 'kpi_power_factor'], history: [savingHistory[2]] },
  'saving.imbalance': { summary: 'Uses the load imbalance reading and saving history for the selected period.', live: ['load_imbalance', 'kpi_load_imbalance'], history: [savingHistory[3]] },
  'saving.totalEnergy': { summary: 'Adds the four energy-saving histories for the selected period.', history: savingHistory },
  'saving.totalCost': { summary: 'Calculates cost from energy-saving history and the configured tariff.', history: savingHistory, projectSources: ['basis'] },
  pwCurrentCons: currentLoad,
  pwMtd: { summary: 'Uses the current-period energy from meter history or the configured month-to-date reading, depending on the template and Energy history settings.', live: ['current_month'], history: hourEnergy, bindings: ['energyTotal', 'energyHistory'], projectSources: ['boards'] },
  pwPrevMonth: { summary: 'Calculates previous-period energy from hourly energy or board history.', history: hourEnergy, bindings: ['energyHistory'], projectSources: ['boards'] },
  pwCarbon: { summary: 'Uses the carbon reading. The Medical calculation can use month-to-date energy and the project’s emissions factor.', live: ['carbon', 'current_month'], history: hourEnergy, bindings: ['energyTotal', 'energyHistory'], projectSources: ['basis'] },
  pwPeak: peakDemand,
  'anom.meterEnergy': { summary: 'Uses the meters or distribution boards selected for Energy Anomalies. Each meter can have an energy point, history, and a baseline.', projectSources: ['meters', 'boards'] },
  kWaterMeters: { summary: 'Counts water meters and their status from the equipment feed.', projectSources: ['equipment'] },
  kGasMeters: { summary: 'Counts gas meters and their status from the equipment feed.', projectSources: ['equipment'] },
  kWaterConsToday: waterToday, wtToday: waterToday,
  wtAvg: { summary: 'Calculates the average daily draw from water meter history.', history: waterHistory },
  wtTank: { summary: 'Uses the water tank fill percentage.', live: ['water_tank_fill'] },
  wtCap: { summary: 'Uses the water tank capacity.', live: ['water_tank_capacity'] },
  wtVol: { summary: 'Calculates volume from tank capacity and fill percentage.', live: ['water_tank_capacity', 'water_tank_fill'] },
  wtAutonomy: { summary: 'Uses the water autonomy reading.', live: ['water_autonomy_days'] },
  wtRefillFrequency: { summary: 'Uses the tank refill frequency reading.', live: ['water_refill_frequency'] },
  wtLeakStatus: { summary: 'Uses the current water leak status.', live: ['water_leak_status'] },
  wtLeakEvents: { summary: 'Counts events in the leak history. When no separate history is saved, the project can use history from the live leak-status point.', history: ['Water_Leakage_his'], live: ['water_leak_status'] },
  kGasConsToday: gasToday, kGasToday: gasToday,
  gasAvg7: { summary: 'Calculates average daily usage from gas meter history.', history: gasHistory },
  gasMtd: { summary: 'Calculates month-to-date usage from gas meter history.', history: gasHistory },
  spComfort: { summary: 'Uses the project’s comfort compliance reading.', live: ['comfort_compliance'] },
  spIeq: { summary: 'Uses the project’s indoor air quality reading.', live: ['iaq_index'] },
  asRegistered: { summary: 'Counts equipment in the Asset Register.', projectSources: ['equipment'] },
  asInAlarm: { summary: 'Counts registered equipment with alarms from the project’s alarm feed.', projectSources: ['equipment'] },
  asWos: fromWorkOrders,
  'asset.predictedDrift': { summary: 'Uses the predictive model and equipment readings in the supported dashboard.' },
  'systems.hvac.temperature-deviation-index': { summary: 'Uses the HVAC temperature deviation and status readings.', live: ['temp_deviation', 'kpi_temp_deviation'] },
  'systems.hvac.energy-performance': energyPerformance,
  'systems.hvac.comfort-energy-index': { summary: 'Uses the project’s comfort and comfort status readings.', live: ['comfort_compliance', 'kpi_comfort_compliance'] },
  'systems.electrical.peak-demand': peakDemand,
  'systems.electrical.energy-deviation': { summary: 'Uses the electrical energy deviation and status readings.', live: ['energy_deviation', 'kpi_energy_deviation'] },
  'systems.electrical.load-factor': { summary: 'Uses the load factor and status readings.', live: ['load_factor', 'kpi_load_factor'] },
  'systems.electrical.load-imbalance-index': { summary: 'Uses the load imbalance and status readings in the live electrical view.', live: ['load_imbalance', 'kpi_load_imbalance'] },
}

const moduleSources: Partial<Record<DashboardModuleId, KpiDataSource>> = {
  systems: { summary: 'Uses equipment readings, status, or integration health from the selected Systems view. Its renderer determines the inputs.', projectSources: ['equipment'] },
  spaces: { summary: 'Uses occupancy or room data from the Spaces view when available.' },
  maintenance: fromWorkOrders,
  security: { summary: 'Uses records from the selected Security or Life Safety system, such as alarms, devices, or events. Inputs depend on the site integration.' },
  esg: { summary: 'Uses the ESG dashboard’s reporting data, calculations, and configuration. The source varies by metric and reporting period.' },
  exec: { summary: 'Uses the Medical Demo model and its summary calculations.' },
}

/** A plug-in's card reads the one Data Mapping key it names, or none: EKO counts that figure itself */
const pluginInputs = new Map(PLUGIN_MODULES.flatMap(module => [...module.kpis ?? [], ...module.overview?.kpis ?? []]
  .flatMap(group => group.cards.map(card => [card.id, card.input] as const))))

export function kpiDataSource(id: string, module: DashboardModuleId, demoOnly: boolean): KpiDataSource {
  const input = pluginInputs.get(id)
  if (input) return { summary: 'Uses this FIN point. Left empty, Live works the figure out from the mapped equipment where it can.', live: [input] }
  if (pluginInputs.has(id)) return { summary: 'Counted by EKO itself from what it reads. There is no FIN point to choose.' }
  const known = sources[id]
  if (known) return known
  const keys = ENERGY_KPI_FIN_INPUTS[id]
  if (keys) return { summary: 'Uses these live FIN readings when the card is available. Optional fields can be left unmapped.', live: keys }
  if (demoOnly) return { summary: 'Uses the demo template’s model or sample data.' }
  return moduleSources[module] ?? { summary: 'Uses data supplied by its dashboard renderer. This card has no dedicated mapping in Data Mapping.' }
}

export function kpiInputKeys(source: KpiDataSource, settings: ProjectApiSettings, block: 'live' | 'history') {
  return [...new Set((source[block] ?? []).map(key => {
    const binding = source.bindings?.find(id => DASHBOARD_INPUTS[id].defaultKey === key)
    return binding ? settings.dashboard?.bindings?.[binding] || key : key
  }))]
}
