import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

/* Reports read the same site object the Dashboard renders (static/js/data-map.js fills it from FIN).
   These push a FIN payload through data-map and check the report shows what the Dashboard shows. */
const NOW = '2026-11-25T10:00:00Z'   // a Wednesday: week to date is Mon 23 → Wed 25
function studio({ projectId = 'p1', basis = { energyTariff: 0.3, co2Factor: 0.4 }, storage = {} } = {}) {
  let onData
  class TestDate extends Date {
    constructor(...a) { super(...(a.length ? a : [NOW])) }
    static now() { return new Date(NOW).getTime() }
  }
  const DashboardData = { power: null }
  const window = {
    DASHBOARD_OVERLAY: true, DashboardData,
    INJECTED_PROJECT_CONFIG: { projectId, site: { name: 'WARSAN', finProject: 'adnocWarsan', timezone: 'UTC' }, basis },
    addEventListener(type, fn) { if (type === 'dashboard-data') onData = fn },
    EKO_A: { chrome: () => '' }, EKO_LAYOUTS: {},
  }
  const localStorage = { getItem: k => storage[k] ?? null, setItem: (k, v) => { storage[k] = v } }
  const ctx = vm.createContext({ window, Intl, Date: TestDate, console, localStorage })
  for (const f of ['static/dashboard/js/data/site.marsa.js', 'static/js/data-map.js', 'static/dashboard/js/reports/report-api.js',
    'static/dashboard/js/reports/templates/morning-report.js', 'static/dashboard/js/reports/templates/executive-monthly.js'])
    vm.runInContext(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), ctx, { filename: f })
  const site = window.EKO_DATA.marsa
  const E = { data: site, lang: 'en', state: {}, nav: { modules: [] }, t: (k, v) => k + (v ? JSON.stringify(v) : ''),
    alarmCounts: () => ({ assets: [] }), fmtAge: h => h + 'h' }
  return {
    site, window,
    push(data) { DashboardData.power = data; onData({ detail: { type: 'power', data } }) },
    figs(templateId = 'morning-report', period = null) {
      const doc = window.EKO_R.build(E, { templateId, period, params: {} })
      const out = {}
      doc.sections.forEach(s => s.widgets.forEach(w => (w.figures || []).forEach(f => { out[f.id] = f })))
      return Object.assign(out, { doc })
    },
    generate: () => window.EKO_R.generate(E, { templateId: 'morning-report', period: null, params: {} }),
  }
}
const day = (d, kwh) => ({ [d]: { '00:00': kwh, '01:00': kwh, '09:00': kwh } })
const payload = (extra = {}) => Object.assign({ hourly_energy: 42, peak_demand: 75, comfort_compliance: 100, total_water: 12,
  power_history: { Hourly_Energy_Consumption_his: { 2026: { November: Object.assign(day(20, 10), day(23, 20), day(24, 30), day(25, 40)) } } } }, extra)

test('morning report shows the figures the Dashboard shows for the same FIN data', () => {
  const s = studio()
  s.push(payload())
  const f = s.figs()
  assert.equal(s.site.metrics.energyTodayKwh, 120)
  assert.equal(f['metrics.energyTodayMwh'].value, 120)
  assert.equal(f['derived.energyCostTodayAed'].value, 36)            // 120 kWh × 0.3, not the truncated 0.1 MWh × 1000 × 0.3
  assert.deepEqual([f['derived.co2TodayT'].value, f['derived.co2TodayT'].unit], [48, 'kg CO₂'])
  assert.deepEqual([f['metrics.loadNowMw'].value, f['metrics.loadNowMw'].unit], [42, 'kW'])   // was 0.0 MW
  assert.equal(f['metrics.peakTodayMw'].value, 75)
  assert.equal(f['metrics.comfortIndex'].value, 100)
  assert.equal(f['water.todayM3'].value, 12)                          // the live total_water the Site summary shows
  const load = f.doc.sections.find(x => x.id === 'load').widgets.find(w => w.type === 'chart.line')
  assert.equal(load.unit, 'kW')
  assert.ok(load.values.some(v => v != null), 'load chart reads the viewer timeline')
})

test('a missing figure says why: not mapped, no FIN source, rate not set, connection', () => {
  const s = studio({ basis: {} })
  assert.equal(s.figs()['metrics.comfortIndex'].missingKey, 'rpWhy.connection')   // no FIN data yet
  s.push(payload())
  const f = s.figs()
  assert.equal(f['metrics.iaq'].value, null)
  assert.equal(f['metrics.iaq'].missingKey, 'rpWhy.notMapped')
  assert.equal(f['metrics.pfNow'].missingKey, 'rpWhy.notMapped')
  assert.equal(f['water.tankVolumeM3'].missingKey, 'rpWhy.notMapped')
  assert.equal(f['derived.energyCostTodayAed'].value, null)
  assert.equal(f['derived.energyCostTodayAed'].missingKey, 'rpWhy.rate')
  assert.equal(f['metrics.energyTodayMwh'].missingKey, undefined)    // a real reading carries no reason
})

test('week and month windows use the Energy page totals; today-only figures say so', () => {
  const s = studio()
  s.push(payload())
  const sum = a => a.reduce((x, y) => x + y, 0)
  const w = s.figs('morning-report', { kind: 'week' })
  assert.equal(w['metrics.energyTodayMwh'].value, sum(s.site.power.zoneWTD))
  assert.equal(w['metrics.energyTodayMwh'].value, 270)               // Mon 60 + Tue 90 + Wed 120
  assert.equal(w['metrics.energyTodayMwh'].labelKey, 'rpF.energyWtd')
  assert.equal(w['derived.energyCostTodayAed'].value, 81)
  assert.equal(w['metrics.comfortIndex'], undefined)                  // a today figure is not stretched over a week
  const m = s.figs('morning-report', { kind: 'month' })
  assert.equal(m['metrics.energyTodayMwh'].value, 300)               // + Fri 20th
  assert.equal(m['metrics.energyTodayMwh'].basis.windowKey, 'rpWin.mtd')
})

test('report library is per project', async () => {
  const storage = {}
  const a = studio({ projectId: 'marsa', storage }); a.push(payload())
  const doc = await a.generate()                                      // no language model: figures only, still generated
  assert.equal(doc.narration, null)
  assert.equal(a.window.EKO_R.store.list().length, 1)
  const b = studio({ projectId: 'adnoc', storage }); b.push(payload())
  assert.equal(b.window.EKO_R.store.list().length, 0)
  assert.equal(b.window.EKO_R.store.get(doc.id), null)
})
