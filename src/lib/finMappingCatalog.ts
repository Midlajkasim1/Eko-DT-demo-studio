import type { FinResource } from '@/lib/finProjects'
import type { JsonObject } from '@/lib/mappingRows'
import { OPTIONAL_ENERGY_WASTE_KPIS } from '@/lib/dashboard/energyKpis'

/** live = FIN Live Points (one point per key), history = FIN Historical Endpoints (a hisRead query per key) */
export type MappingBlock = 'live' | 'history'

export interface CatalogEntry {
  key: string
  block: MappingBlock
  group: string
  label: string
  /** Where the dashboard shows it, and in what unit */
  shows: string
  /** Units a fitting FIN point has; a point with another unit ranks lower */
  units?: string[]
  /** Str for a status word, status for a flag or status word, absent for a reading. */
  kind?: 'Str' | 'status'
  /** FIN point names that fit, folded (lower case, letters and digits only) */
  words: string[]
  /** false: in the backend's key list, but no dashboard page reads it */
  used: boolean
}

export const GROUP_UNUSED = 'Not shown on the dashboard yet'
export const GROUP_MARSA = 'Marsa Al Arab boards'
/** The Data Centre page figures: listed only for a Data Centre dashboard (or where one is already mapped) */
export const GROUP_DC = 'Data Centre'

const live = (key: string, group: string, label: string, shows: string, words: string[], units?: string[], kind?: CatalogEntry['kind']): CatalogEntry =>
  ({ key, block: 'live', group, label, shows, words, units, kind, used: group !== GROUP_UNUSED })
const hist = (key: string, group: string, label: string, shows: string, words: string[], units?: string[], kind?: CatalogEntry['kind']): CatalogEntry =>
  ({ key, block: 'history', group, label, shows, words, units, kind, used: group !== GROUP_UNUSED })

const OVERVIEW = 'Overview'
const SYSTEMS = 'Systems'
const ENERGY = 'Energy'
const WASTE_RISK = 'Energy Waste & Risk'
const SAVING = 'Energy Saving'
const POWER = 'Power'
const UTIL = 'Utilities'
const WATER = 'Water'
const GAS = 'Gas'

const BOARDS: [string, string, string][] = [
  ['mcc1', 'Hourly_EC_MCC1_his', 'MCC 1'], ['mcc2', 'Hourly_EC_MCC2_his', 'MCC 2'], ['smdb_kit', 'Hourly_EC_SMDB_KIT_his', 'Kitchen SMDB'],
  ['lvfp', 'Hourly_EC_LVFP_his', 'LVFP'], ['ats', 'Hourly_EC_ATS_his', 'ATS'], ['sump_pump', 'Hourly_EC_SP_his', 'Sump pump'],
]

export const MAPPING_CATALOG: CatalogEntry[] = [
  live('dc_chillers_running', GROUP_DC, 'Chillers running', 'Data Centre', ['totalchillersrunning', 'sitechillersrunning', 'plantchillersrunning']),
  live('dc_gen_state', GROUP_DC, 'Generator', 'Data Centre · status', ['sitegeneratorstatus', 'plantgeneratorstatus'], undefined, 'status'),
  live('dc_ats_source', GROUP_DC, 'Transfer switch on', 'Data Centre · status', ['siteactivesource', 'plantactivesource'], undefined, 'Str'),
  live('dc_mdb_power', GROUP_DC, 'Main board power', 'Data Centre · kW', ['totalmainboardpower', 'sitemainboardpower', 'plantmainboardpower'], ['kW']),
  live('dc_ups_output', GROUP_DC, 'UPS output', 'Data Centre · kW', ['totalupsoutput', 'siteupsoutput', 'plantupsoutput'], ['kW']),
  live('dc_pdu_load', GROUP_DC, 'PDU load', 'Data Centre · kW', ['totalpduload', 'sitepduload', 'plantpduload'], ['kW']),
  live('dc_ups_efficiency', GROUP_DC, 'UPS efficiency, average', 'Data Centre · %', ['totalupsefficiency', 'siteupsefficiency', 'plantupsefficiency'], ['%']),
  live('dc_battery_time', GROUP_DC, 'Lowest battery time', 'Data Centre · min', ['totalbatteryruntime', 'sitebatteryruntime', 'plantbatteryruntime'], ['min']),
  live('dc_battery_charge', GROUP_DC, 'Lowest battery charge', 'Data Centre · %', ['totalbatterycharge', 'sitebatterycharge', 'plantbatterycharge'], ['%']),
  live('dc_power_factor', GROUP_DC, 'Power factor, average', 'Data Centre', ['totalpowerfactor', 'sitepowerfactor', 'plantpowerfactor']),
  live('dc_tx_winding', GROUP_DC, 'Hottest transformer winding', 'Data Centre · °C', ['totaltransformerwindingtemp', 'sitetransformerwindingtemp', 'planttransformerwindingtemp'], ['°C']),
  live('dc_chw_supply', GROUP_DC, 'Chilled water supply', 'Data Centre · °C', ['totalchilledwatersupplytemp', 'sitechilledwatersupplytemp', 'plantchilledwatersupplytemp'], ['°C']),
  live('dc_chiller_cooling', GROUP_DC, 'Cooling output, chillers', 'Data Centre · kW', ['totalchillercoolingoutput', 'sitechillercoolingoutput', 'plantchillercoolingoutput'], ['kW']),
  live('dc_chiller_load', GROUP_DC, 'Chiller load, average', 'Data Centre · %', ['totalplantchillerload', 'siteplantchillerload', 'plantplantchillerload'], ['%']),
  live('dc_chiller_cop', GROUP_DC, 'Chiller COP, average', 'Data Centre', ['totalplantcop', 'siteplantcop', 'plantplantcop']),
  live('dc_cooling_power', GROUP_DC, 'Cooling power', 'Data Centre · kW', ['totalcoolingpower', 'sitecoolingpower', 'plantcoolingpower'], ['kW']),
  live('dc_cdu_cooling', GROUP_DC, 'Liquid cooling output', 'Data Centre · kW', ['totalliquidcoolingoutput', 'siteliquidcoolingoutput', 'plantliquidcoolingoutput'], ['kW']),
  live('dc_return_air', GROUP_DC, 'Warmest hall return air', 'Data Centre · °C', ['totalhallreturnairtemp', 'sitehallreturnairtemp', 'planthallreturnairtemp'], ['°C']),
  live('dc_outside_air', GROUP_DC, 'Outside air', 'Data Centre · °C', ['totaloutsideairtemp', 'siteoutsideairtemp', 'plantoutsideairtemp'], ['°C']),
  live('dc_rack_inlet', GROUP_DC, 'Hottest rack inlet', 'Data Centre · °C', ['totalrackinlettemp', 'siterackinlettemp', 'plantrackinlettemp'], ['°C']),
  live('dc_envelope', GROUP_DC, 'Time in the recommended envelope', 'Data Centre · %', ['totalenvelopecompliance', 'siteenvelopecompliance', 'plantenvelopecompliance'], ['%']),
  live('dc_pue', GROUP_DC, 'PUE', 'Data Centre', ['totalpue', 'sitepue', 'plantpue']),
  live('dc_cue', GROUP_DC, 'CUE', 'Data Centre', ['totalcue', 'sitecue', 'plantcue']),
  live('dc_cooling_ratio', GROUP_DC, 'Cooling per kW of IT', 'Data Centre', ['totalcoolingperit', 'sitecoolingperit', 'plantcoolingperit']),
  live('dc_co2', GROUP_DC, 'CO2, this month', 'Data Centre · t', ['totalco2emissions', 'siteco2emissions', 'plantco2emissions'], ['t']),
  live('dc_wue', GROUP_DC, 'WUE', 'Data Centre · L/kWh', ['totalwue', 'sitewue', 'plantwue'], ['L/kWh']),
  live('dc_water_use', GROUP_DC, 'Water use, this month', 'Data Centre · m³', ['totalwateruse', 'sitewateruse', 'plantwateruse'], ['m³']),
  live('dc_facility_energy', GROUP_DC, 'Facility energy, this month', 'Data Centre · MWh', ['totalfacilityenergy', 'sitefacilityenergy', 'plantfacilityenergy'], ['MWh', 'kWh']),
  live('dc_it_energy', GROUP_DC, 'IT energy, this month', 'Data Centre · MWh', ['totalitenergy', 'siteitenergy', 'plantitenergy'], ['MWh', 'kWh']),
  live('dc_peak_power', GROUP_DC, 'Peak demand, this month', 'Data Centre · kW', ['totalpeakpower', 'sitepeakpower', 'plantpeakpower'], ['kW']),
  live('dc_gen_power', GROUP_DC, 'Generator output', 'Data Centre · kW', ['totalgeneratoroutput', 'sitegeneratoroutput', 'plantgeneratoroutput'], ['kW']),
  live('dc_gen_fuel', GROUP_DC, 'Lowest generator fuel', 'Data Centre · %', ['totalgeneratorfuel', 'sitegeneratorfuel', 'plantgeneratorfuel'], ['%']),
  live('dc_gen_coolant', GROUP_DC, 'Hottest generator coolant', 'Data Centre · °C', ['totalgeneratorcoolanttemp', 'sitegeneratorcoolanttemp', 'plantgeneratorcoolanttemp'], ['°C']),
  live('dc_gen_battery', GROUP_DC, 'Lowest start battery voltage', 'Data Centre · V', ['totalstartbatteryvoltage', 'sitestartbatteryvoltage', 'plantstartbatteryvoltage'], ['V']),
  live('dc_it_load', GROUP_DC, 'IT load', 'Data Centre · kW', ['totalitload', 'siteitload', 'plantitload'], ['kW']),
  live('dc_fuel_autonomy', GROUP_DC, 'Fuel autonomy', 'Data Centre · h', ['totalfuelautonomy', 'sitefuelautonomy', 'plantfuelautonomy'], ['h']),
  live('dc_mttr', GROUP_DC, 'Mean work order duration', 'Data Centre · h', ['totalworkorderduration', 'siteworkorderduration', 'plantworkorderduration'], ['h']),
  live('dc_ups_feeds', GROUP_DC, 'UPS feeds', 'Data Centre · status', ['totalupsfeeds', 'siteupsfeeds', 'plantupsfeeds'], undefined, 'Str'),
  live('dc_hall_feeds', GROUP_DC, 'Hall feeds', 'Data Centre · status', ['totalhallfeeds', 'sitehallfeeds', 'planthallfeeds'], undefined, 'Str'),
  live('dc_loaded_hall', GROUP_DC, 'Most loaded hall', 'Data Centre · status', ['totalmostloadedhall', 'sitemostloadedhall', 'plantmostloadedhall'], undefined, 'Str'),
  live('dc_days_to_80', GROUP_DC, 'Days to 80 percent power', 'Data Centre · days', ['totaldaysto80percent', 'sitedaysto80percent', 'plantdaysto80percent']),
  live('dc_stranded', GROUP_DC, 'Stranded capacity', 'Data Centre · kW', ['totalstrandedcapacity', 'sitestrandedcapacity', 'plantstrandedcapacity'], ['kW']),
  live('dc_tcs_supply', GROUP_DC, 'TCS supply', 'Data Centre · °C', ['totaltcssupplytemp', 'sitetcssupplytemp', 'planttcssupplytemp'], ['°C']),
  live('dc_tcs_return', GROUP_DC, 'TCS return', 'Data Centre · °C', ['totaltcsreturntemp', 'sitetcsreturntemp', 'planttcsreturntemp'], ['°C']),
  live('dc_tcs_flow', GROUP_DC, 'TCS flow', 'Data Centre · L/min', ['totaltcsflow', 'sitetcsflow', 'planttcsflow'], ['L/min', 'L/s']),
  live('dc_tcs_dp', GROUP_DC, 'TCS differential pressure', 'Data Centre · bar', ['totaltcsdiffpressure', 'sitetcsdiffpressure', 'planttcsdiffpressure'], ['bar', 'kPa']),
  live('dc_approach', GROUP_DC, 'Approach', 'Data Centre · K', ['totalapproachtemp', 'siteapproachtemp', 'plantapproachtemp'], ['K', '°C']),
  live('dc_gen_available', GROUP_DC, 'Generators available', 'Data Centre', ['totalgeneratorsavailable', 'sitegeneratorsavailable', 'plantgeneratorsavailable']),
  live('dc_gen_next_test', GROUP_DC, 'Next monthly generator test', 'Data Centre · status', ['totalgeneratornexttest', 'sitegeneratornexttest', 'plantgeneratornexttest'], undefined, 'Str'),
  live('dc_gen_load_bank', GROUP_DC, 'Oldest load bank test', 'Data Centre · days', ['totalgeneratorloadbanktest', 'sitegeneratorloadbanktest', 'plantgeneratorloadbanktest']),
  live('dc_period_pue', GROUP_DC, 'Period PUE', 'Data Centre', ['totalperiodpue', 'siteperiodpue', 'plantperiodpue']),
  live('dc_run_rate', GROUP_DC, 'Last 28 days run rate', 'Data Centre · MWh a day', ['totalenergyrunrate', 'siteenergyrunrate', 'plantenergyrunrate'], ['MWh']),
  live('comfort_compliance', OVERVIEW, 'Comfort', 'Overview, Spaces, Systems › HVAC · %', ['thermalcomfortcompliance', 'comfortcompliance', 'comfortindex', 'comfort'], ['%']),
  live('kpi_comfort_compliance', SYSTEMS, 'Comfort energy status', 'Systems › HVAC', ['kpicomfortenergyindex', 'kpicomfortcompliance', 'comfortenergystatus'], undefined, 'Str'),
  live('iaq_index', OVERVIEW, 'IAQ', 'Overview, Spaces', ['iaqindex', 'iaq', 'indoorairquality']),
  live('temp_deviation', SYSTEMS, 'Temperature deviation', 'Systems › HVAC', ['tempdeviation', 'temperaturedeviation', 'temperaturestabilityindex'], ['°C', 'K', '%']),
  live('kpi_temp_deviation', SYSTEMS, 'Temperature deviation status', 'Systems › HVAC', ['kpitemperaturestabilityindex', 'kpitempdeviation', 'kpitemperaturedeviation'], undefined, 'Str'),
  live('hourly_energy', ENERGY, 'Current consumption', 'Energy › Consumption, Overview · energy this hour, kWh',
    ['hourlyenergyconsumption', 'hourlyenergy', 'activepower', 'totalpower'], ['kWh', 'kW', 'MW']),
  live('current_month', ENERGY, 'Energy this month', 'Energy · month to date, kWh or MWh', ['currentmonthenergyconsumption', 'currentmonth', 'monthtodate', 'monthlyenergy', 'mtdenergy'], ['kWh', 'MWh']),
  live('carbon', ENERGY, 'Carbon', 'Energy · kg CO₂/h', ['carbonemissions', 'carbonemission', 'carbon', 'co2emissions'], ['kg', 'kgCO2', 'kgCO₂']),
  live('energy_performance', ENERGY, 'Energy performance', 'Energy › Summary, Systems › HVAC · %, status', ['energyperformanceoverall', 'energyperformance'], ['%']),
  live('kpi_energy_performance', ENERGY, 'Energy performance status', 'Energy › Summary, Systems › HVAC', ['kpienergyperformanceoverall', 'kpienergyperformance', 'energyperformancestatus'], undefined, 'Str'),
  live('energy_deviation', ENERGY, 'Energy deviation', 'Energy, Systems › Electrical · %', ['energydeviation'], ['%']),
  live('kpi_energy_deviation', ENERGY, 'Energy deviation status', 'Energy › Summary, Systems › Electrical', ['kpipowerdeviation', 'kpienergydeviation', 'energydeviationstatus'], undefined, 'Str'),
  live('load_factor', ENERGY, 'Load factor', 'Energy, Systems › Electrical · %', ['loadfactor'], ['%']),
  live('kpi_load_factor', ENERGY, 'Load factor status', 'Energy, Systems › Electrical', ['kpiloadfactor', 'loadfactorstatus'], undefined, 'Str'),
  live('after_hours_deviation', ENERGY, 'Overnight load', 'Energy · %', ['afterhoursdeviation', 'overnightdeviation'], ['%']),
  live('kpi_after_hours_ratio', ENERGY, 'Overnight status', 'Energy', ['kpiovernightloaddeviation', 'kpiafterhoursratio', 'afterhoursratio'], undefined, 'Str'),
  live('hvac_epr', ENERGY, 'HVAC performance', 'Energy', ['hvacepr', 'hvacenergyperformanceratio']),
  live('kpi_hvac_epr', ENERGY, 'HVAC status', 'Energy', ['kpihvacepr'], undefined, 'Str'),
  live('power_factor', ENERGY, 'Power factor', 'Energy · ratio', ['powerfactor', 'pf']),
  live('kpi_power_factor', ENERGY, 'Power factor status', 'Energy', ['kpipowerfactordeviation', 'kpipowerfactor', 'kpipf', 'powerfactorstatus'], undefined, 'Str'),
  live('load_imbalance', ENERGY, 'Load imbalance', 'Energy, Systems › Electrical · %', ['loadimbalanceindex', 'loadimbalance', 'loadunbalance', 'phaseimbalance', 'phaseunbalance'], ['%']),
  live('kpi_load_imbalance', ENERGY, 'Load imbalance status', 'Energy, Systems › Electrical', ['kpiloadimbalanceindex', 'kpiloadimbalance', 'kpiloadunbalance', 'kpiimbalance', 'loadimbalancestatus'], undefined, 'Str'),
  live('energy_loss_idle', WASTE_RISK, 'Idle waste', 'Energy · kWh', ['savingidleloadkpi', 'energylossidle', 'idleloss'], ['kWh']),
  live('cost_impact_idle', WASTE_RISK, 'Idle cost', 'Energy', ['costimpactidle']),
  live('energy_loss_hvac', WASTE_RISK, 'HVAC waste', 'Energy · kWh', ['savinghvaceprkpi', 'energylosshvac', 'hvacloss'], ['kWh']),
  live('cost_impact_hvac', WASTE_RISK, 'HVAC cost', 'Energy', ['costimpacthvac']),
  live('energy_loss_pf', WASTE_RISK, 'Power factor waste', 'Energy · kWh', ['savingpfkpi', 'energylosspf', 'energylosspowerfactor', 'pfloss'], ['kWh']),
  live('cost_impact_pf', WASTE_RISK, 'Power factor cost', 'Energy', ['costimpactpf', 'costimppf', 'costimpactpowerfactor', 'costimppowerfactor']),
  live('energy_loss_imbalance', WASTE_RISK, 'Load imbalance waste', 'Energy · kWh', ['savingloadimbkpi', 'energylossimbalance', 'energylossloadimbalance', 'energylossunbalance'], ['kWh']),
  live('cost_impact_imbalance', WASTE_RISK, 'Load imbalance cost', 'Energy', ['costimpactimbalance', 'costimpimbalance', 'costimpactloadimbalance', 'costimploadimbalance']),
  ...OPTIONAL_ENERGY_WASTE_KPIS.flatMap(({ label, unit, readingLabel, points: [reading, status, waste, cost] }) => [
    live(reading, WASTE_RISK, readingLabel, `Energy · ${unit}`, [reading.replace(/_/g, ''), readingLabel.toLowerCase().replace(/[^a-z0-9]/g, '')], [unit]),
    live(status, WASTE_RISK, `${label} status`, 'Energy', [status.replace(/_/g, '')], undefined, 'Str'),
    live(waste, WASTE_RISK, `${label} energy waste`, 'Energy · kWh', [waste.replace(/_/g, '')], ['kWh', 'MWh']),
    live(cost, WASTE_RISK, `${label} cost impact`, 'Energy · project currency', [cost.replace(/_/g, '')]),
  ]),
  live('total_waste_energy', WASTE_RISK, 'Total waste energy', 'Energy · kWh', ['totalwasteenergy', 'totalenergywaste'], ['kWh']),
  live('total_waste_cost', WASTE_RISK, 'Total waste cost', 'Energy', ['totalwastecost', 'totalcostimpact']),
  live('waste_risk_month_energy', WASTE_RISK, 'Monthly energy for risk bars', 'Energy · month-to-date kWh or MWh', ['currentmonthenergyconsumption', 'monthtodate', 'monthlyenergy'], ['kWh', 'MWh']),
  live('peak_demand', POWER, 'Peak demand today', 'Power, Systems › Electrical · live daily peak, kW or MW', ['peakdemanddaily', 'dailypeakdemand', 'peakdemand', 'maxdemand'], ['kW', 'MW']),
  live('kpi_peak_demand', POWER, 'Peak demand status', 'Power, Systems › Electrical', ['kpipeakdemand', 'peakdemandstatus'], undefined, 'Str'),
  live('total_water', WATER, 'Water today', 'Overview and Utilities summary · m³ when hourly water history is unmapped', ['waterconsumptiontoday', 'dailywaterconsumption', 'totalwater', 'waterusage', 'waterconsumption'], ['m³', 'm3']),
  live('water_tank_fill', WATER, 'Tank fill level', 'Water · % full', ['tankfilllevel', 'watertanklevel', 'tanklevel'], ['%']),
  live('water_tank_capacity', WATER, 'Tank capacity', 'Water · m³', ['tankcapacity', 'watertankcapacity'], ['m³', 'm3']),
  live('water_autonomy_days', WATER, 'Days of autonomy', 'Water · days', ['daysofautonomy', 'waterautonomy'], ['d', 'day', 'days']),
  live('water_leak_status', WATER, 'Current leak status', 'Water · on/off or status', ['waterleakage', 'waterleakstatus', 'waterleakageevents'], undefined, 'status'),
  live('water_refill_frequency', WATER, 'Refill frequency', 'Water · reading and unit', ['refillfrequency', 'tankrefillfrequency']),
  live('total_gas', UTIL, 'Gas today', 'Utilities · m³', ['gasconsumption', 'totalgas'], ['m³', 'm3']),
  ...BOARDS.map(([k, , name]) => live(k, GROUP_MARSA, name, 'Power · kW', [k], ['kW', 'kWh'])),
  live('energy_intensity', GROUP_UNUSED, 'Energy use intensity', '', ['energyuseintensity', 'eui', 'hvaceui'], ['kWh/m²']),
  live('after_hours_load', GROUP_UNUSED, 'After-hours load', '', ['afterhoursload'], ['kW', 'kWh']),
  live('daily_energy', GROUP_UNUSED, 'Energy today', '', ['dailyenergy', 'dailyenergyconsumption'], ['kWh']),
  live('target_monthly', GROUP_UNUSED, 'Monthly energy target', '', ['targetmonthly', 'monthlytarget'], ['kWh']),
  live('target_current', GROUP_UNUSED, 'Energy target to date', '', ['targetcurrent'], ['kWh']),
  ...['mcc1', 'mcc2', 'lvfp', 'ats', 'sp', 'smdb'].map(b => live(`peak_demand_${b}`, GROUP_UNUSED, `Peak demand, ${b.toUpperCase()}`, '', [`peakdemand${b}`], ['kW'])),
  live('saving_idle_load', GROUP_UNUSED, 'Saving from idle load', '', ['savingidleload'], ['kWh']),
  live('saving_hvac_epr', GROUP_UNUSED, 'Saving from HVAC performance', '', ['savinghvacepr'], ['kWh']),
  live('avg_zone_temp', GROUP_UNUSED, 'Average zone temperature', '', ['avgzonetemp', 'averagezonetemp'], ['°C']),
  live('avg_zone_temp_sp', GROUP_UNUSED, 'Average zone set point', '', ['avgzonetempsp'], ['°C']),
  live('ra_co2', GROUP_UNUSED, 'Return air CO₂', '', ['raco2', 'returnairco2'], ['ppm']),

  hist('Hourly_Energy_Consumption_his', ENERGY, 'Energy by hour', 'Energy · kWh or MWh',
    ['hourlyenergyconsumption', 'energyconsumption', 'hourlyenergy'], ['kWh', 'MWh']),
  hist('Carbon_Emissions_his', ENERGY, 'Carbon emissions history', 'Energy History · kg CO₂ per hour, or kg CO₂/h',
    ['carbonemissions'], ['kg', 'kg/h', 'kgCO₂', 'kgCO₂/h']),
  hist('Energy_Performance_his', ENERGY, 'Energy performance history', 'Energy › Summary · last 7 days chart, 7-day average', ['energyperformance'], ['%']),
  // Energy Saving: four dedicated FIN points' daily history, summed for the period picked on Energy (data-map.js savingDays).
  // Client-confirmed: never the Energy Waste points (no ENERGY_LOSS words, no fallback to them) and never the month-to-date
  // SAVING_*_KPI points (no words that match them: summed per day, they would count each day many times). Unmapped is a dash.
  hist('energy_saving_hvac_his', SAVING, 'HVAC energy saving', 'Energy › Energy Saving · daily kWh, summed for the period', ['energysavinghvac'], ['kWh']),
  hist('energy_saving_idle_his', SAVING, 'Idle load energy saving', 'Energy › Energy Saving · daily kWh, summed for the period', ['energysavingidle'], ['kWh']),
  hist('energy_saving_imbalance_his', SAVING, 'Load imbalance energy saving', 'Energy › Energy Saving · daily kWh, summed for the period',
    ['energysavingloadimb', 'energysavingimbalance', 'energysavingunbalance'], ['kWh']),
  hist('energy_saving_pf_his', SAVING, 'Power factor energy saving', 'Energy › Energy Saving · daily kWh, summed for the period',
    ['energysavingpf', 'energysavingpowerfactor'], ['kWh']),
  hist('Peak_Demand_his', POWER, 'Peak demand', 'Power · historical trend, kW or MW', ['peakdemanddaily', 'dailypeakdemand', 'peakdemand'], ['kW', 'MW']),
  hist('Hourly_Water_Consumption_his', WATER, 'Water use per hour', 'Water · consumption for each hour, summed across periods',
    ['waterconsumptionhourly', 'hourlywaterconsumption', 'hourlywaterusage'], ['m³', 'm3', 'm³/h', 'm3/h']),
  hist('Total_Water_Consumption_his', WATER, 'Cumulative water meter', 'Water · total meter readings, differenced to get usage', ['totalwaterconsumption', 'waterconsumption'], ['m³', 'm3']),
  hist('Water_Leakage_his', WATER, 'Leakage events (30 days)', 'Water · defaults to the Current leak status point', ['waterleakage', 'waterleakstatus', 'waterleakageevents'], undefined, 'status'),
  hist('Total_Gas_Consumption_his', GAS, 'Gas meter', 'Gas · m³', ['gasconsumption', 'totalgasconsumption'], ['m³', 'm3']),
  ...BOARDS.map(([k, h, name]) => hist(h, GROUP_MARSA, name, 'Power · kWh', [k], ['kWh'])),
  hist('Energy_Deviation_his', GROUP_UNUSED, 'Energy deviation history', '', ['energydeviation'], ['%']),
  hist('Energy_Use_Intensity_his', GROUP_UNUSED, 'Energy use intensity history', '', ['energyuseintensity', 'hvaceui'], ['kWh/m²']),
  hist('Daily_Energy_Consumption_his', GROUP_UNUSED, 'Energy by day', '', ['dailyenergyconsumption'], ['kWh']),
  hist('After_Hours_Load_his', GROUP_UNUSED, 'After-hours load history', '', ['afterhoursload'], ['kW', 'kWh']),
]

/** Settings shows the Energy Saving history rows inside the live Energy Waste & Risk section, as one (FinPointMapping.tsx) */
export { SAVING as SAVING_GROUP, WASTE_RISK as WASTE_RISK_GROUP }
export const LIVE_GROUPS = [GROUP_DC, OVERVIEW, SYSTEMS, ENERGY, WASTE_RISK, POWER, WATER, UTIL, GROUP_UNUSED]
export const HISTORY_GROUPS = [ENERGY, SAVING, POWER, WATER, GAS, GROUP_UNUSED]

export const catalogFor = (block: MappingBlock) => MAPPING_CATALOG.filter(e => e.block === block)
export const catalogEntry = (block: MappingBlock, key: string) => MAPPING_CATALOG.find(e => e.block === block && e.key === key)

/** The page each name in a reading's "shows" text stands for */
const SHOWN_ON: [RegExp, string][] = [[/Systems › HVAC/, 'systems.hvac'], [/Systems › Electrical/, 'systems.electrical'],
  [/\b(Energy|Power)\b/, 'energy'], [/\b(Water|Utilities|Gas)\b/, 'utilities'], [/\bSpaces\b/, 'spaces']]

/** pages = null: every general reading. A set of the pages that are on: only the readings one of them shows. */
const onAPage = (e: CatalogEntry, pages: ReadonlySet<string> | null) => e.group === GROUP_DC ? !!pages?.has('datacentre')
  : !pages || SHOWN_ON.some(([name, page]) => pages.has(page) && name.test(e.shows))

/** Shared readings plus this project's saved keys. Pass schema keys only for the backend-verified
 * standard project: Marsa's boards and meter histories must not become defaults for other sites. */
export function mappingKeys(block: MappingBlock, value: JsonObject | undefined, standardKeys?: string[], pages: ReadonlySet<string> | null = null): string[] {
  const saved = (key: string) => Object.prototype.hasOwnProperty.call(value ?? {}, key)
  const known = catalogFor(block).filter(e => saved(e.key) || ((e.group !== GROUP_MARSA || standardKeys !== undefined) && onAPage(e, pages)))
  return [...new Set([...known.map(e => e.key), ...(standardKeys ?? []), ...Object.keys(value ?? {})])]
}

export const foldName = (s: string) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')

/** A FIN point as the editor shows it: the equipment and point names FIN uses, without the site name in front */
export interface PointView {
  ref: string
  equip: string
  point: string
  unit: string
  kind: string
  his: boolean
  /** FIN's own display name, as in the point list */
  fin: string
  search: string
}

/** The site name every equipment name starts with ("HOSPITAL "), or '' */
export function sitePrefix(points: FinResource[]): string {
  const firsts = points.map(p => (p.equip || '').split(' ')).filter(w => w.length > 1).map(w => w[0])
  if (firsts.length < 2) return ''
  const counts = new Map<string, number>()
  firsts.forEach(w => counts.set(w, (counts.get(w) ?? 0) + 1))
  const [top, n] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]
  return n >= firsts.length * 0.6 ? top + ' ' : ''
}

const stripMacro = (s: string) => s.replace(/^\\?\$\w+Ref\s+/, '')

export function pointView(r: FinResource, prefix: string): PointView {
  const equipFull = r.equip || ''
  const equip = prefix && equipFull.startsWith(prefix) ? equipFull.slice(prefix.length) : equipFull
  let point = stripMacro(r.navName || r.name || '')
  for (const lead of [equipFull + ' ', equip + ' ']) if (lead.trim() && point.startsWith(lead)) point = point.slice(lead.length)
  if (prefix && point.startsWith(prefix)) point = point.slice(prefix.length)
  const fin = /\$/.test(r.name || '') ? `${equipFull} ${point}`.trim() : (r.name || '')
  const view = { ref: r.ref, equip, point: point || r.ref, unit: r.unit || '', kind: r.kind || '', his: !!r.his, fin }
  return { ...view, search: `${equip} ${point} ${view.unit} ${fin} ${r.ref}`.toLowerCase() }
}

export const pointViews = (points: FinResource[] | undefined): PointView[] => {
  const list = points ?? []
  const prefix = sitePrefix(list)
  return list.map(p => pointView(p, prefix)).sort((a, b) => pointTitle(a).localeCompare(pointTitle(b), undefined, { numeric: true }))
}

export const pointTitle = (v: PointView) => (v.equip ? `${v.equip} › ${v.point}` : v.point)

/** How well a point fits a key; 0 or less does not fit. A history key only takes a point that keeps history. */
export function pointScore(entry: CatalogEntry, v: PointView): number {
  if (entry.block === 'history' && !v.his) return 0
  const name = foldName(v.point)
  let score = 0
  entry.words.forEach((w, i) => {
    const bonus = Math.max(0, 3 - i)
    if (name === w) score = Math.max(score, 12 + bonus)
    else if (name.includes(w)) score = Math.max(score, 7 + bonus)
  })
  if (!score) return 0
  if (entry.units?.length && v.unit) score += entry.units.includes(v.unit) ? 4 : -5
  if (entry.kind !== 'status') {
    const wantStr = entry.kind === 'Str'
    if (v.kind === 'Bool' || (v.kind === 'Str' && !wantStr)) score -= 10
    else if (v.kind === 'Number' && wantStr) score -= 4
  }
  if (/fd&d|fault|alarm/i.test(v.point)) score -= 6
  return score
}

export function rankPoints(entry: CatalogEntry, views: PointView[], max = 5): PointView[] {
  return views.map(v => ({ v, s: pointScore(entry, v) })).filter(x => x.s >= 8)
    .sort((a, b) => b.s - a.s || pointTitle(a.v).localeCompare(pointTitle(b.v))).slice(0, max).map(x => x.v)
}

/** Any spelling of a point ID (@p:ekoHospital:r:…, p:{project}:r:…, r:…, the bare ref) as a mapping stores it */
export function normalizeRef(text: string): string | null {
  const s = String(text || '').trim().replace(/^@/, '').replace(/^"|"$/g, '')
  let m = /^p:[^:\s]+:r:([\w.-]+)$/.exec(s)
  if (m) return `p:{project}:r:${m[1]}`
  m = /^r:([\w.-]+)$/.exec(s)
  if (m) return `p:{project}:r:${m[1]}`
  if (/^[0-9a-f]{8}-[0-9a-f]{8}$/i.test(s)) return `p:{project}:r:${s}`
  return null
}

/** The point a stored value names: a live point ID, or the point a hisRead query reads */
export function pointRefOf(value: string): string | null {
  const direct = normalizeRef(value)
  if (direct) return direct
  let text = String(value || '')
  try { text = decodeURIComponent(text.replace(/\+/g, ' ')) } catch { /* read it as written */ }
  const m = /(?:hisRead|readById)\(@?(p:[^:,)\s]+:r:[\w.-]+)/.exec(text)
  return m ? normalizeRef(m[1]) : null
}

/** The history query the backend reads for a point: the same shape as config.json's, from the first of the month six months back */
export function historyExpression(ref: string, now = new Date()): string {
  const start = new Date(now.getFullYear(), now.getMonth() - 6, 1)
  const ymd = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-01`
  return `/api/{project}/eval?expr=hisRead(@${ref},${ymd}..today()%2C%7B-limit%7D)`
}

/** A query in historyExpression's shape (any start date), so the point alone describes it */
export const isStandardHistory = (value: string) =>
  /^\/api\/\{project\}\/eval\?expr=hisRead\(@p:\{project\}:r:[\w.-]+,\d{4}-\d{2}-\d{2}\.\.today\(\)%2C%7B-limit%7D\)$/.test(value)

/** A point named as people write it: "AHU_01 › RA Temp", "AHU_01/RA Temp", or FIN's display name */
export function findPointByName(text: string, views: PointView[]): PointView | null {
  const want = foldName(text)
  if (!want) return null
  return views.find(v => foldName(pointTitle(v)) === want || foldName(v.fin) === want || foldName(`${v.equip} ${v.point}`) === want) ?? null
}

/* ------------------------------------------------------------------ boards */

/** The live key a board with its own FIN point is read under; its chart history adds `_his` */
export const boardKey = (name: string) => 'board_' + (name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'unnamed')

export const meterHistoryKey = (name: string) => boardKey(name).replace(/^board_/, 'meter_') + '_his'
export const meterBaselineKey = (name: string) => boardKey(name).replace(/^board_/, 'meter_') + '_base'

const ENERGY_UNITS = ['kWh', 'MWh', 'Wh']

/** "PMU, EM; MSB" → ['PMU', 'EM', 'MSB'] */
export const meterPrefixes = (text: string) => String(text || '').split(/[,;]/).map(p => p.trim().toUpperCase()).filter(Boolean)

/** Equipment with voltage, current and energy points reads like an electricity meter, whatever its name */
function meterLike(list: PointView[]): boolean {
  const has = (word: RegExp, units: string[]) => list.some(v => units.includes(v.unit) || word.test(v.point))
  return has(/volt/i, ['V', 'kV']) && has(/current|amps?\b/i, ['A']) && has(/energy|kwh/i, ENERGY_UNITS)
}

export function meterEnergyPoint(views: PointView[]): PointView | undefined {
  const kept = views.filter(v => v.his && v.kind !== 'Bool' && v.kind !== 'Str')
  const named = (v: PointView) => /energy|kwh/i.test(v.point)
  return kept.find(v => ENERGY_UNITS.includes(v.unit) && /total|import|active/i.test(v.point))
    ?? kept.find(v => ENERGY_UNITS.includes(v.unit))
    ?? kept.find(named)
}

export function meterSuggestions(views: PointView[], prefix: string): { equip: string; point?: PointView; byName: boolean }[] {
  const wanted = meterPrefixes(prefix)
  const byEquip = new Map<string, PointView[]>()
  for (const v of views) if (v.equip) byEquip.set(v.equip, [...(byEquip.get(v.equip) ?? []), v])
  return [...byEquip.entries()]
    .flatMap(([equip, list]) => {
      const byName = wanted.some(p => equip.toUpperCase().startsWith(p))
      return byName || meterLike(list) ? [{ equip, point: meterEnergyPoint(list), byName }] : []
    })
    .sort((a, b) => a.equip.localeCompare(b.equip, undefined, { numeric: true }))
}

const ACRONYMS = /^(hvac|ahu|fahu|fcu|ups|it|ev|mcc|smdb|mdb|lv|mv|ats)$/i

function boardName(part: string): string {
  const s = part.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\s]+/g, ' ').trim()
  if (ACRONYMS.test(s)) return s.toUpperCase()
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()
}

/** FIN points that read like one board's energy: "HourlyHvacEnergy" (HVAC), "GF_ENERGY_CONSUMPTION" (GF). */
export function boardSuggestions(views: PointView[]): { name: string; view: PointView }[] {
  const out: { name: string; view: PointView }[] = []
  for (const v of views) {
    if (v.kind && v.kind !== 'Number') continue
    if (v.unit && !['kWh', 'MWh'].includes(v.unit)) continue
    const hourly = /^Hourly(.+?)Energy$/i.exec(v.point.replace(/[\s_]+/g, ''))
    const floor = /^([A-Za-z0-9]{1,3})_ENERGY_CONSUMPTION$/i.exec(v.point)
    const part = hourly ? hourly[1] : floor ? floor[1] : null
    if (!part || /^(consumption|total|daily)$/i.test(part)) continue
    out.push({ name: hourly ? boardName(part) : part.toUpperCase(), view: v })
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
}

/** A current kWh point named BaselineHVAC, BaselineLighting, BaselineSmallPower, or BaselineHourlyEC. */
export function baselineSuggestions(views: PointView[]): { name: string; view: PointView }[] {
  const out: { name: string; view: PointView }[] = []
  for (const v of views) {
    if (v.kind && v.kind !== 'Number') continue
    const compact = v.point.replace(/[\s_]+/g, '')
    const matched = /^Baseline(.+)$/i.exec(compact)
    if (!matched) continue
    const raw = matched[1].replace(/energy$/i, '')
    const part = raw.replace(/^hourly/i, '')
    const name = !part || /^ec$/i.test(part) ? 'Energy' : boardName(part)
    out.push({ name, view: v })
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
}

/* ------------------------------------------------------------------ CSV */

export function toCsv(rows: string[][]): string {
  const cell = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
  return rows.map(r => r.map(c => cell(String(c ?? ''))).join(',')).join('\r\n') + '\r\n'
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const s = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++
      row.push(cell); cell = ''
      if (row.some(x => x.trim())) rows.push(row)
      row = []
    } else cell += c
  }
  row.push(cell)
  if (row.some(x => x.trim())) rows.push(row)
  return rows
}

const MAPPING_HEADER = ['block', 'key', 'reading', 'shown_on_dashboard', 'fin_point_id', 'fin_point_name', 'unit']

/** Every key of both blocks, with the point each one is mapped to now. The same columns import back. */
export function mappingCsv(liveValue: JsonObject | undefined, historyValue: JsonObject | undefined, views: PointView[], extraKeys: { live?: string[]; history?: string[] } = {}, pages: ReadonlySet<string> | null = null): string {
  const byRef = new Map(views.map(v => [v.ref, v]))
  const rows: string[][] = [MAPPING_HEADER]
  for (const [block, value, extra] of [['live', liveValue, extraKeys.live], ['history', historyValue, extraKeys.history]] as const) {
    const keys = mappingKeys(block, value, extra, pages)
    for (const key of keys) {
      const entry = catalogEntry(block, key)
      const raw = typeof value?.[key] === 'string' ? (value[key] as string) : ''
      const ref = raw ? pointRefOf(raw) : null
      const view = ref ? byRef.get(ref) : undefined
      const id = block === 'history' && !isStandardHistory(raw) ? raw : (ref ?? raw)
      rows.push([block, key, entry?.label ?? '', entry ? (entry.used ? 'yes' : 'no') : 'own key', id, view ? pointTitle(view) : '', view?.unit ?? ''])
    }
  }
  return toCsv(rows)
}

export function pointListCsv(views: PointView[]): string {
  return toCsv([['fin_point_id', 'equipment', 'point', 'unit', 'kind', 'keeps_history', 'fin_name'],
    ...views.map(v => [v.ref, v.equip, v.point, v.unit, v.kind, v.his ? 'yes' : 'no', v.fin])])
}

export interface CsvImport {
  live: Record<string, string>
  history: Record<string, string>
  applied: number
  /** rows whose point could not be found by its name */
  unresolved: string[]
  error?: string
}

const BLOCK_NAMES: Record<string, MappingBlock> = {
  live: 'live', readings: 'live', finlivepoints: 'live', livepoints: 'live',
  history: 'history', finendpoints: 'history', endpoints: 'history', historicalendpoints: 'history',
}

/** A mapping CSV back into entries. A blank point leaves the key as it is; a history point becomes its hisRead query. */
export function importMappingCsv(text: string, views: PointView[], now = new Date()): CsvImport {
  const out: CsvImport = { live: {}, history: {}, applied: 0, unresolved: [] }
  const rows = parseCsv(text)
  if (!rows.length) return { ...out, error: 'The file is empty.' }
  const head = rows[0].map(h => foldName(h))
  const col = (...names: string[]) => head.findIndex(h => names.includes(h))
  const cBlock = col('block'), cKey = col('key'), cId = col('finpointid', 'finpoint', 'pointid', 'value'), cName = col('finpointname', 'pointname')
  if (cKey < 0 || (cId < 0 && cName < 0)) return { ...out, error: 'The file needs a key column and a fin_point_id or fin_point_name column.' }
  for (const r of rows.slice(1)) {
    const key = (r[cKey] ?? '').trim()
    if (!key) continue
    const blockText = cBlock >= 0 ? foldName(r[cBlock] ?? '') : ''
    const block: MappingBlock | undefined = BLOCK_NAMES[blockText] ?? (cBlock < 0 ? (/_his$/i.test(key) ? 'history' : 'live') : undefined)
    if (!block) continue
    const idText = cId >= 0 ? (r[cId] ?? '').trim() : ''
    const nameText = cName >= 0 ? (r[cName] ?? '').trim() : ''
    const asValue = (ref: string) => (block === 'history' ? historyExpression(ref, now) : ref)
    let value: string | null = null
    if (block === 'history' && idText.startsWith('/')) value = idText
    else if (idText && normalizeRef(idText)) value = asValue(normalizeRef(idText) as string)
    else {
      const named = findPointByName(nameText || idText, views)
      if (named) value = asValue(named.ref)
      else if (idText && block === 'live') value = idText
      else if (idText || nameText) { out.unresolved.push(`${key}: ${nameText || idText}`); continue }
    }
    if (!value) continue
    out[block][key] = value
    out.applied++
  }
  return out
}
