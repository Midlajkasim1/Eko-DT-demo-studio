import type { DashboardModuleId } from './contracts'
import { OPTIONAL_ENERGY_WASTE_KPIS } from './energyKpis'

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
  { id: 'exec', label: 'Executive Summary', tier: 'add-on', medicalDefault: true,
    availability: 'Appears in the sidebar in Medical Demo for the Executive and Facility Manager roles.', subpages: [] },
  { id: 'systems', label: 'Systems', tier: 'add-on', medicalDefault: true, standardDefault: true, subpages: [
    { id: 'hvac', label: 'HVAC & Mechanical' },
    { id: 'electrical', label: 'Electrical' },
    { id: 'life', label: 'Life Safety' },
    { id: 'security', label: 'Security' },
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
  availability?: string
}

export const DASHBOARD_WIDGETS: readonly {
  module: DashboardModuleId
  label: string
  widgets: readonly DashboardWidget[]
}[] = [
  { module: 'energy', label: 'Consumption', widgets: [
    { id: 'widget.power.share', label: 'Distribution Board Share' },
    { id: 'widget.power.trend', label: 'Energy Trend' },
    { id: 'widget.power.boards', label: 'Distribution Boards' },
    { id: 'widget.power.peak', label: 'Peak Demand Trend', excludeAdnoc: true },
  ] },
  { module: 'assets', label: 'Equipment Analytics', widgets: [
    { id: 'widget.asset.history', label: 'Equipment History', availability: 'Includes Actual vs Setpoint when both series are available.' },
  ] },
  { module: 'spaces', label: 'Heat Map', widgets: [
    { id: 'widget.heat.ranking', label: 'Ranking and Rooms' },
    { id: 'widget.heat.layers', label: 'Heat Map Layers' },
    { id: 'widget.heat.details', label: 'Selected Zone or Room' },
  ] },
]

interface DashboardKpiCard extends DashboardKpiAvailability {
  id: string
  label: string
  availability?: string
  optInLive?: boolean
}

interface DashboardKpiGroup extends DashboardKpiAvailability {
  module: DashboardModuleId
  label: string
  cards: readonly DashboardKpiCard[]
}

export const DASHBOARD_KPIS: readonly DashboardKpiGroup[] = [
  { module: 'overview', label: 'Site Summary', cards: [
    { id: 'overview.energy', label: "Energy Today" },
    { id: 'overview.facility', label: "Facility Load", profiles: ['medicalLive', 'medicalDemo'] },
    { id: 'overview.water', label: "Water Today" },
    { id: 'overview.gas', label: "Gas Today", profiles: ['standard'] },
    { id: 'overview.comfort', label: "Comfort Energy Index", profiles: ['standard', 'adnoc'] },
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
  { module: 'energy', label: 'Historical Energy', profiles: ['medicalLive'], cards: [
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
  { module: 'energy', label: 'Energy Saving Totals', profiles: ['adnoc'], cards: [
    { id: 'saving.totalEnergy', label: 'Total Energy Saving' },
    { id: 'saving.totalCost', label: 'Total Cost Impact' },
  ] },
  { module: 'energy', label: 'Consumption', cards: [
    { id: 'pwCurrentCons', label: "Current Consumption" },
    { id: 'pwMtd', label: "Current Period Energy" },
    { id: 'pwPrevMonth', label: "Previous Period Energy" },
    { id: 'pwCarbon', label: "Carbon Emission" },
    { id: 'pwPeak', label: "Peak Demand" },
  ] },
  { module: 'energy', label: 'System Benchmark', mode: 'demo', cards: [
    { id: 'benchIntensity', label: "Site Intensity Today", profiles: ['standard', 'adnoc'] },
    { id: 'benchHighest', label: "Highest System", profiles: ['standard', 'adnoc'] },
    { id: 'benchInBand', label: "In Band", profiles: ['standard', 'adnoc'] },
    { id: 'ep.bn.k.actual', label: "Actual, Month To Date", profiles: ['medicalDemo'] },
    { id: 'ep.bn.k.gap', label: "Gap Against Design", profiles: ['medicalDemo'] },
    { id: 'ep.bn.k.over', label: "Systems Over Design", profiles: ['medicalDemo'] },
    { id: 'ep.bn.k.eui', label: "Building EUI", profiles: ['medicalDemo'] },
  ] },
  { module: 'energy', label: 'Anomalies', cards: [
    { id: 'anom.meterEnergy', label: "Meter Consumption Cards" },
  ] },
  { module: 'energy', label: 'Forecasting', mode: 'demo', cards: [
    { id: 'fcstPeakDay', label: "Forecast Peak Day", profiles: ['standard', 'adnoc'] },
    { id: 'fcstMonthEnd', label: "Month-end Projection" },
    { id: 'fcstBasis', label: "Basis", profiles: ['standard', 'adnoc'] },
    { id: 'ep.fc.k.next', label: "Next Month Forecast", profiles: ['medicalDemo'] },
    { id: 'ep.fc.k.peak', label: "Forecast Peak", profiles: ['medicalDemo'] },
    { id: 'fc.noFcT', label: "Forecast Availability", profiles: ['medicalDemo'] },
  ] },
  { module: 'energy', label: 'Forecast Fit', profiles: ['medicalDemo'], cards: [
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
  { module: 'utilities', label: 'Water', cards: [
    { id: 'wtToday', label: "Consumption Today" },
    { id: 'wtAvg', label: "7-day Average Draw" },
    { id: 'wtTank', label: "Tank Level" },
    { id: 'wtAutonomy', label: "Days Of Autonomy" },
  ] },
  { module: 'utilities', label: 'Water Tank and Leaks', cards: [
    { id: 'wtCap', label: "Tank capacity" },
    { id: 'wtVol', label: "Current volume" },
    { id: 'wtRefillFrequency', label: "Refill frequency" },
    { id: 'wtLeakStatus', label: "Current leak status" },
    { id: 'wtLeakEvents', label: "Leakage events (30 days)" },
  ] },
  { module: 'utilities', label: 'Gas', cards: [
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
  { module: 'spaces', label: 'Occupancy', cards: [
    { id: 'occ.k.now', label: "Current Occupancy" },
    { id: 'occ.k.cap', label: "Occupancy as a Share of Capacity" },
    { id: 'occ.k.peak', label: "Peak Today So Far" },
    { id: 'occ.k.rooms', label: "Rooms In Use" },
  ] },
  { module: 'security', label: 'Cameras', cards: [
    { id: 'sp.cam.online', label: "Camera Online Rate" },
    { id: 'sp.cam.rec', label: "Recording" },
    { id: 'sp.cam.off', label: "Offline Cameras" },
    { id: 'sp.cam.seen', label: "Last seen" },
    { id: 'sec.cam.totalT', label: "Cameras" },
  ] },
  { module: 'security', label: 'Access Control', cards: [
    { id: 'sp.acc.ns', label: "Doors not secure" },
    { id: 'sp.acc.rOff', label: "Readers offline" },
    { id: 'sp.acc.today', label: "Events today" },
    { id: 'sec.acc.events', label: "Door events today" },
    { id: 'sec.acc.forced', label: "Forced doors" },
    { id: 'sec.acc.held', label: "Doors held open" },
    { id: 'sec.acc.tail', label: "Tailgating" },
  ] },
  { module: 'security', label: 'Fire & Life Safety', cards: [
    { id: 'sp.fi.active', label: "Active alarms" },
    { id: 'sp.fi.pre', label: "Pre-alarms" },
    { id: 'sp.fi.faults', label: "Faults" },
    { id: 'sp.fi.iso', label: "Isolations" },
    { id: 'sp.fi.devices', label: "Devices" },
  ] },
  { module: 'security', label: 'Emergency Power', cards: [
    { id: 'sp.pw.gen', label: "Generator" },
    { id: 'sp.pw.aut', label: "Autonomy" },
    { id: 'sp.pw.xfer', label: "Transfer time" },
    { id: 'sp.pw.fuel', label: "Fuel" },
    { id: 'sp.pw.upsRt', label: "UPS runtime" },
    { id: 'sec.pw.gens', label: "Generators" },
    { id: 'sec.pw.ups', label: "UPS units" },
    { id: 'sec.pw.ats', label: "Transfer switches" },
  ] },
  { module: 'security', label: 'Evacuation', cards: [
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
  { module: 'security', label: 'Nurse Call', cards: [
    { id: 'nc.h.active', label: "Active Calls" },
    { id: 'nc.h.oldest', label: "Oldest Call" },
    { id: 'nc.h.last2', label: "Calls, Last 2 Hours" },
    { id: 'nc.h.median', label: "Median Response" },
    { id: 'nc.h.slowest', label: "Slowest Answer, 24 Hours" },
  ] },
  { module: 'security', label: 'Intrusion & Perimeter', cards: [
    { id: 'p2.in.armed', label: "Armed" },
    { id: 'p2.in.disarmed', label: "Disarmed" },
    { id: 'p2.in.alarm', label: "In Alarm" },
    { id: 'p2.in.bypassed', label: "Bypassed" },
  ] },
  { module: 'security', label: 'Security Health', cards: [
    { id: 'p2.h.off', label: "Offline Devices" },
    { id: 'p2.h.lastFire', label: "Last Detector Test" },
    { id: 'p2.h.lastGen', label: "Last Generator Test" },
  ] },
  { module: 'security', label: 'System Status', cards: [
    { id: 'security.status.fire', label: "Fire" },
    { id: 'security.status.access', label: "Access" },
    { id: 'security.status.cctv', label: "CCTV" },
    { id: 'security.status.intrusion', label: "Intrusion" },
    { id: 'security.status.power', label: "Emergency power" },
    { id: 'security.status.nurse', label: "Nurse call" },
  ] },
  { module: 'security', label: 'Response Summary', cards: [
    { id: 'sw.kpi.open', label: "Open events" },
    { id: 'sw.kpi.oldest', label: "Oldest unacknowledged" },
    { id: 'sw.kpi.tta', label: "Time to acknowledge" },
    { id: 'sw.kpi.ttc', label: "Time to clear" },
    { id: 'sw.kpi.off', label: "Devices offline" },
  ] },
  { module: 'systems', label: 'HVAC & Mechanical', cards: [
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
  { module: 'systems', label: 'Electrical', cards: [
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
  { module: 'systems', label: 'Life Safety', cards: [
    { id: 'systems.life.overall-health', label: "Overall Health" },
    { id: 'systems.life.smoke-detectors-online', label: "Smoke Detectors Online" },
    { id: 'systems.life.fire-system-health', label: "Fire System Health" },
    { id: 'systems.life.sprinkler-pressure', label: "Sprinkler Pressure" },
    { id: 'systems.life.emergency-lighting', label: "Emergency Lighting" },
    { id: 'systems.life.egress-routes', label: "Egress Routes" },
  ] },
  { module: 'systems', label: 'Security', cards: [
    { id: 'systems.security.overall-health', label: "Overall Health" },
    { id: 'systems.security.cameras-online', label: "Cameras Online" },
    { id: 'systems.security.access-control-health', label: "Access Control Health" },
    { id: 'systems.security.badge-read-success', label: "Badge Read Success" },
    { id: 'systems.security.perimeter-integrity', label: "Perimeter Integrity" },
    { id: 'systems.security.forced-held-doors', label: "Forced / Held Doors" },
  ] },
  { module: 'systems', label: 'Data Health', cards: [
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
  { module: 'esg', label: 'Target vs Actual', cards: [
    { id: 'esg.t.hOn', label: "On Track" },
    { id: 'esg.t.hOff', label: "Off Track" },
    { id: 'esg.t.hOther', label: "KPIs Without Sufficient Data" },
  ] },
  { module: 'esg', label: 'Target vs Actual Table', cards: [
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
  { module: 'esg', label: 'Net-Zero Pathway', cards: [
    { id: 'esg.nz.proT', label: "Pathway To Date" },
    { id: 'esg.nz.nzT', label: "Net Zero Year" },
    { id: 'esg.nz.strandT', label: "Stranding Year" },
  ] },
  { module: 'esg', label: 'Utility Bills', cards: [
    { id: 'esg.b.hMatched', label: "Matched Bills" },
    { id: 'esg.b.hVar', label: "Variance Or Estimated" },
    { id: 'esg.b.hMissing', label: "Missing Bills" },
  ] },
  { module: 'esg', label: 'Reporting', cards: [
    { id: 'esg.r.hNext', label: "Next Submission" },
    { id: 'esg.r.hRev', label: "Reviewed" },
    { id: 'esg.r.hSub', label: "Submitted" },
  ] },
]
