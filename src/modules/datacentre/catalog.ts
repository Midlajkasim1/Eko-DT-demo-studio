import type { PluginModule } from '../registry'

/** A figure at the top of the pages: its card ID is its Data Mapping key (dc_mdb_power -> dc.kpi.mdb_power, as live.js reads it) */
const card = (input: string, label: string) => ({ id: `dc.kpi.${input.slice(3)}`, label, input })
/** The equipment table of one kind (live.js: dc.w.<kind>) */
const table = (kind: string, label: string) => ({ id: `dc.w.${kind}`, label })

// The name is also in static/dashboard/modules/datacentre/module.js ('dc.mod', English and Arabic)
export const datacentreModule = {
  id: 'datacentre',
  label: 'Data Centre',
  availability: 'Listed only with the Data Centre template.',
  scripts: ['/static/dashboard/modules/datacentre/demo-data.js', '/static/dashboard/modules/datacentre/module.js',
    '/static/dashboard/modules/datacentre/schematic.js',
    '/static/dashboard/modules/datacentre/schematic-panel.js',
    '/static/dashboard/modules/datacentre/schematic-trace.js',
    '/static/dashboard/modules/datacentre/capacity.js',
    '/static/dashboard/modules/datacentre/capacity-plan.js',
    '/static/dashboard/modules/datacentre/addhall.js',
    '/static/dashboard/modules/datacentre/thermal-rack.js',
    '/static/dashboard/modules/datacentre/kpi.js',
    '/static/dashboard/modules/datacentre/efficiency.js',
    '/static/dashboard/modules/datacentre/rackchg.js',
    '/static/dashboard/modules/datacentre/datahealth.js',
    '/static/dashboard/modules/datacentre/correlation.js',
    '/static/dashboard/modules/datacentre/points-catalogue.js',
    '/static/dashboard/modules/datacentre/points.js',
    '/static/dashboard/modules/datacentre/cdu.js',
    '/static/dashboard/modules/datacentre/whatif.js',
    '/static/dashboard/modules/datacentre/replay.js',
    '/static/dashboard/modules/datacentre/recorder.js',
    '/static/dashboard/modules/datacentre/cfd.js',
    '/static/dashboard/modules/datacentre/rack-open.js',
    '/static/dashboard/modules/datacentre/pages.js',
    // last: it wraps the pages above with FIN's readings
    '/static/dashboard/modules/datacentre/live.js'],
  demoData: true,
  hybrid: true,
  mappingByPage: true,
  kpis: [
    { label: 'Power', cards: [card('dc_mdb_power', 'Main board power'), card('dc_ups_output', 'UPS output'), card('dc_pdu_load', 'PDU load'),
      card('dc_ups_efficiency', 'UPS efficiency, average'), card('dc_battery_time', 'Lowest battery time'), card('dc_battery_charge', 'Lowest battery charge'),
      card('dc_power_factor', 'Power factor, average'), card('dc_tx_winding', 'Hottest transformer winding')] },
    { label: 'Cooling', cards: [card('dc_chillers_running', 'Chillers running'), card('dc_chw_supply', 'Chilled water supply'),
      card('dc_chiller_cooling', 'Cooling output, chillers'), card('dc_chiller_load', 'Chiller load, average'), card('dc_chiller_cop', 'Chiller COP, average'),
      card('dc_cooling_power', 'Cooling power'), card('dc_cdu_cooling', 'Liquid cooling output')] },
    { label: 'Thermal', cards: [card('dc_rack_inlet', 'Hottest rack inlet'), card('dc_envelope', 'Time in the recommended envelope'),
      card('dc_return_air', 'Warmest hall return air'), card('dc_outside_air', 'Outside air')] },
    { label: 'Energy and water', cards: [card('dc_pue', 'PUE'), card('dc_cue', 'CUE'), card('dc_cooling_ratio', 'Cooling per kW of IT'),
      card('dc_co2', 'CO2, this month'), card('dc_wue', 'WUE'), card('dc_water_use', 'Water use, this month'),
      card('dc_facility_energy', 'Facility energy, this month'), card('dc_it_energy', 'IT energy, this month'), card('dc_peak_power', 'Peak demand, this month')] },
    { label: 'Generators', cards: [card('dc_gen_state', 'Generator'), card('dc_ats_source', 'Transfer switch on'), card('dc_gen_power', 'Generator output'),
      card('dc_gen_fuel', 'Lowest generator fuel'), card('dc_gen_coolant', 'Hottest generator coolant'), card('dc_gen_battery', 'Lowest start battery voltage')] },
  ],
  widgets: [
    { label: 'Side panels', widgets: [{ id: 'dc.w.alarms', label: 'Active alarms' }, { id: 'dc.w.equipment', label: 'Equipment summary' }] },
    { label: 'Equipment tables', widgets: [table('chiller', 'Chillers'), table('cdu', 'Liquid cooling units (CDU)'), table('crah', 'CRAH units'),
      table('fcw', 'Fan coil walls'), table('rtu', 'Rooftop units'), table('vav', 'VAV units'), table('fd', 'Fire dampers'), table('rmu', 'Ring main unit'),
      table('tx', 'Transformers'), table('ats', 'Transfer switch'), table('gen', 'Generators'), table('mdb', 'Main boards (MDB)'), table('ups', 'UPS'),
      table('upsdb', 'UPS boards'), table('pdu', 'PDUs'), table('smdb', 'Sub-main boards'), table('mcc', 'Motor control centres'),
      table('db', 'Distribution boards'), table('rack', 'Racks')] },
  ],
  // Each also in module.js: its nav "subs" entry, page and words
  subpages: [
    { id: 'power', label: 'Power chain' },
    { id: 'pq', label: 'Power quality' },
    { id: 'schem', label: 'Schematic' },
    { id: 'thermal', label: 'Thermal' },
    { id: 'triage', label: 'Alarm Center' },
    { id: 'capacity', label: 'Capacity' },
    { id: 'cdu', label: 'Liquid cooling (CDU)' },
    { id: 'gens', label: 'Generators' },
    { id: 'eff', label: 'Efficiency' },
    { id: 'kpi', label: 'KPIs' },
    { id: 'cfd', label: 'CFD' },
    { id: 'corr', label: 'Correlation' },
    { id: 'points', label: 'Points used' },
    { id: 'rc', label: 'Rack changes (DCIM)' },
    { id: 'health', label: 'Data health' },
  ],
  // As in the reference: these four pages, with the subpages a data centre has. HVAC and the rest can be ticked.
  pages: {
    on: ['systems', 'assets', 'maintenance', 'security'],
    off: ['systems.hvac', 'systems.life', 'systems.security', 'systems.other', 'security.cams', 'security.access',
      'security.intr', 'security.fire', 'security.power', 'security.nurse', 'security.health'],
  },
} as const satisfies PluginModule
