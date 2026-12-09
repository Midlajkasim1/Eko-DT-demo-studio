import type { PluginModule } from '../registry'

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
    '/static/dashboard/modules/datacentre/thermal-rack.js',
    '/static/dashboard/modules/datacentre/kpi.js',
    '/static/dashboard/modules/datacentre/efficiency.js',
    '/static/dashboard/modules/datacentre/rackchg.js',
    '/static/dashboard/modules/datacentre/datahealth.js',
    '/static/dashboard/modules/datacentre/correlation.js',
    '/static/dashboard/modules/datacentre/cfd.js',
    '/static/dashboard/modules/datacentre/rack-open.js'],
  demoData: true,
  // Each also in module.js: its nav "subs" entry, page and words
  subpages: [
    { id: 'power', label: 'Power chain' },
    { id: 'pq', label: 'Power quality' },
    { id: 'schem', label: 'Schematic' },
    { id: 'thermal', label: 'Thermal' },
    { id: 'triage', label: 'Alarm Center' },
    { id: 'capacity', label: 'Capacity' },
    { id: 'gens', label: 'Generators' },
    { id: 'eff', label: 'Efficiency' },
    { id: 'kpi', label: 'KPIs' },
    { id: 'corr', label: 'Correlation' },
    { id: 'rc', label: 'Rack changes (DCIM)' },
    { id: 'health', label: 'Data health' },
  ],
} as const satisfies PluginModule
