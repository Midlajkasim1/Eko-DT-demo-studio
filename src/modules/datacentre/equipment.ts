// Data Centre equipment in Data Mapping: the kinds of equipment and the readings the dashboard shows for each.
// The dashboard shows only what a project maps here (static/dashboard/modules/datacentre/live.js, whose columns use
// these field keys). The name patterns and field keys only offer suggestions from the FIN points; nothing is read by name.
import { foldName, type PointView } from '@/lib/finMappingCatalog'
import type { DcEquipmentLink } from '@/types'

export interface DcField { key: string; label: string; also?: string[] }
export interface DcType { id: string; label: string; match: RegExp; fields: DcField[] }

const f = (key: string, label: string, ...also: string[]): DcField => ({ key, label, also })
const type = (id: string, label: string, match: RegExp, ...fields: DcField[]): DcType => ({ id, label, match, fields })

const run = f('RunStatus', 'Running'), alarm = f('AlarmStatus', 'Alarm'), trip = f('TripStatus', 'Trip')
const incTrip = f('IncomerTripStatus', 'Incomer trip'), incomer = f('IncomerBreakerStatus', 'Incomer breaker'), breaker = f('BreakerStatus', 'Breaker')
const power = f('ActivePower', 'Power'), volt = f('Voltage', 'Voltage'), amps = f('Current', 'Current'), hz = f('Frequency', 'Frequency')
const leak = f('LeakDetectionAlarm', 'Leak'), cooling = f('CoolingOutput', 'Cooling output'), coolCap = f('CoolingCapacity', 'Rated cooling')
const flow = (key: string) => f(key, 'Flow')
const lighting = f('LightingLoad', 'Lighting'), small = f('SmallPowerLoad', 'Small power')
const hallAir = [f('SATAvg', 'Supply air'), f('SATSp', 'Supply air set point'), f('RATAvg', 'Return air'), f('RATSp', 'Return air set point'),
  f('RAHum', 'Return humidity'), f('FanSpeed', 'Fan speed'), f('CHWValvePos', 'Valve')]

export const DC_TYPES: DcType[] = [
  type('chiller', 'Chiller', /^CHILLER/i, run, alarm, trip, f('ChillerLoad', 'Load'), f('CHWSTemp', 'Water supply'), f('CHWSTempSp', 'Set point'),
    f('CHWRTemp', 'Water return'), flow('CHWFlow'), cooling, f('ChillerCapacity', 'Rated cooling'), power, f('ChillerCOP', 'COP'), f('CHWDeltaT', 'Delta T'), f('OperatingHours', 'Run hours')),
  type('cdu', 'Liquid cooling unit (CDU)', /^CDU_/i, run, alarm, f('CDULoad', 'Load'), cooling, coolCap, f('TCSSupplyTemp', 'Supply'), f('TCSSupplyTempSp', 'Set point'),
    f('TCSReturnTemp', 'Return'), flow('TCSFlow'), f('TCSDiffPressure', 'Pressure difference'), f('FWSSupplyTemp', 'Facility supply'), f('FWSReturnTemp', 'Facility return'),
    f('ApproachTemp', 'Approach'), f('FWSValvePos', 'Valve'), f('PumpSpeed', 'Pump speed'), f('FilterDp', 'Filter drop'), f('RoomDewPoint', 'Dew point'), leak, power),
  type('crah', 'CRAH unit', /^CRAH/i, run, alarm, ...hallAir, cooling, coolCap, power, leak),
  type('fcw', 'Fan coil wall', /^FCW/i, run, alarm, ...hallAir, f('ContainmentDP', 'Containment'), cooling, coolCap, power, leak),
  type('rtu', 'Rooftop unit', /^RTU/i, run, alarm, f('SAT', 'Supply air'), f('SATSp', 'Set point'), f('RAT', 'Return air'), f('OATemp', 'Outside air'),
    f('SupplyFanSpeed', 'Fan speed'), f('SupplyAirFlow', 'Airflow'), cooling, power),
  type('vav', 'VAV unit', /^VAV/i, alarm, f('ZoneTemp', 'Zone'), f('ZoneTempSp', 'Set point'), f('AirFlow', 'Airflow'), f('DamperPos', 'Damper')),
  type('fd', 'Fire damper', /^FD_/i, f('DamperStatus', 'Damper'), f('FireAlarmSignal', 'Fire signal')),
  type('upsdb', 'UPS board', /^UPS_DB/i, incomer, incTrip, power, volt),
  type('ups', 'UPS', /^H?UPS(_|$)/i, alarm, f('UPSMode', 'Mode'), f('UPSLoad', 'Load'), f('OutputPower', 'Output power'), f('RatedCapacity', 'Rated'),
    f('BatteryCharge', 'Battery'), f('BatteryRuntime', 'Battery time'), f('BatteryVoltage', 'Battery voltage'), f('InputPower', 'Input power'),
    f('InputVoltage', 'Input voltage'), f('OutputVoltage', 'Output voltage'), f('UPSEfficiency', 'Efficiency')),
  type('pdu', 'PDU', /^PDU/i, alarm, breaker, trip, power, f('RatedCapacity', 'Rated'), amps, volt),
  type('smdb', 'Sub-main board', /^SMDB/i, alarm, incomer, incTrip, power, f('ChillerLoad', 'Chillers'), f('RTULoad', 'Rooftop units'), f('CRAHLoad', 'CRAH units'),
    f('FCWLoad', 'Fan walls'), f('CDULoad', 'CDU units'), f('LifeSafetyLoad', 'Life safety'), lighting, small),
  type('mdb', 'Main board (MDB)', /^MDB/i, alarm, incomer, incTrip, power, amps, volt, hz, f('PowerFactor', 'Power factor')),
  type('mcc', 'Motor control centre', /^MCC/i, alarm, trip, power, amps, volt),
  type('db', 'Distribution board', /^DB_/i, alarm, power, lighting, small),
  type('tx', 'Transformer', /^(MV_)?TX/i, alarm, f('HighTempAlarm', 'High temperature'), f('PrimaryVoltage', 'Primary voltage'), f('SecondaryVoltage', 'Secondary voltage'), f('WindingTemp', 'Winding')),
  type('rmu', 'Ring main unit', /^RMU/i, alarm, breaker, trip, f('Source1Sts', 'Source 1'), f('Source2Sts', 'Source 2'), volt),
  type('ats', 'Transfer switch', /^ATS/i, alarm, f('ActiveSource', 'On source'), f('SourceA_Available', 'Source A'), f('SourceB_Available', 'Source B', 'SoureB_Available')),
  type('gen', 'Generator', /^(DIESEL|GEN|DG_)/i, run, alarm, f('AutoMode', 'Auto mode'), f('GenBreakerStatus', 'Breaker'), power, volt, hz,
    f('FuelLevel', 'Fuel'), f('CoolantTemp', 'Coolant'), f('StartBatteryVoltage', 'Start battery')),
  type('rack', 'Rack', /^RACK/i, alarm, f('InletTempTop', 'Inlet top'), f('InletTempMiddle', 'Inlet middle'), f('InletTempBottom', 'Inlet bottom'),
    f('OutletTemp', 'Outlet'), f('PowerA', 'Power A'), f('PowerB', 'Power B'), f('RackTotalPower', 'Power')),
]

export const dcType = (id: string) => DC_TYPES.find(t => t.id === id)

/** The kind an equipment's name suggests, or '' */
export function dcTypeFromName(equip: string): string {
  const name = equip.trim().replace(/^DATA_?CENTER[\s_-]+/i, '').replace(/[\s-]+/g, '_')
  return DC_TYPES.find(t => t.match.test(name))?.id ?? ''
}

/** The equipment's own points that carry a field's name, for the fields not mapped yet */
export function dcFill(row: DcEquipmentLink, views: PointView[]): Record<string, string> {
  const own = new Map(views.filter(v => v.equip === row.equip).map(v => [foldName(v.point), v.ref]))
  const out = { ...row.points }
  for (const field of dcType(row.type)?.fields ?? []) {
    if (out[field.key]) continue
    const ref = [field.key, ...(field.also ?? [])].map(n => own.get(foldName(n))).find(Boolean)
    if (ref) out[field.key] = ref
  }
  return out
}

/** FIN equipment not in the list yet whose name suggests a kind, with the points that carry a field's name */
export function dcSuggestions(views: PointView[], rows: DcEquipmentLink[]): DcEquipmentLink[] {
  const listed = new Set(rows.map(r => r.equip))
  return [...new Set(views.map(v => v.equip).filter(Boolean))]
    .filter(equip => !listed.has(equip) && dcTypeFromName(equip))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map(equip => {
      const row: DcEquipmentLink = { name: equip, type: dcTypeFromName(equip), equip, points: {} }
      return { ...row, points: dcFill(row, views) }
    })
}
