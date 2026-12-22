/**
 * The shared FIN settings the Studio's exports fall back to when a project does not set its own. They are the same values as backend/site_defaults.py (a test,
 * backend/tests/test_site_defaults.py, keeps the two equal). Nothing here belongs to one site: a project brings its own points, endpoints and boards.
 */
export interface ExportBaseConfig {
  realtime_endpoints: Record<string, string>
  polling: { live_ms: number, realtime_ms: number }
  [key: string]: unknown
}

export const EXPORT_BASE_CONFIG: ExportBaseConfig = {
  realtime_endpoints: {
    points: '/api/{project}/eval?expr=readAll(point+or+cmd+or+sensor+or+rule+or+diag)',
    equipment: '/api/{project}/read?filter=equip',
    alarms: '/api/{project}/eval?expr=readAll(equip+or+point).alarms(today)',
  },
  polling: { live_ms: 5000, realtime_ms: 30000 },
}
