import type { PluginModule } from '../registry'

// The name is also in static/dashboard/modules/datacentre/module.js ('dc.mod', English and Arabic)
export const datacentreModule = {
  id: 'datacentre',
  label: 'Data Centre',
  availability: 'Listed only with the Data Centre template.',
  scripts: ['/static/dashboard/modules/datacentre/module.js'],
  demoData: false,
} as const satisfies PluginModule
