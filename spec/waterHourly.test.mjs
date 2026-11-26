import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

/* Hourly water consumption from the meter totalizer (ADNOC Utilities: water report): data-map.js water.totalizerHours +
   report-api.js table.waterHourly. Harness copied from energySaving.test.mjs.
   Energy Waste and Energy Cost by period (ADNOC): the four waste points' daily Saving history, data-map.js savingDays + EKO_SAVING.
   Harness copied from adnocReports.test.mjs. ADNOC reports (window.EKO_ADNOC): no IAQ or gas, energy as the Energy page shows it, values without explanations.
   Harness copied from reportsFinData.test.mjs. Reports read the same site object the Dashboard renders (static/js/data-map.js fills it from FIN).
   These push a FIN payload through data-map and check the report shows what the Dashboard shows. */
const NOW = '2026-11-25T10:00:00Z'   // a Wednesday: week to date is Mon 23 → Wed 25
function studio({ projectId = 'p1', basis = { energyTariff: 0.3, co2Factor: 0.4 }, storage = {}, adnoc = false } = {}) {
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
    EKO_A: { chrome: () => '' }, EKO_LAYOUTS: {}, EKO_ADNOC: adnoc,
    EKO_C: { esc: s => String(s ?? ''), sevGlyph: () => '', sevAction: () => '' },
  }
  const localStorage = { getItem: k => storage[k] ?? null, setItem: (k, v) => { storage[k] = v } }
  const ctx = vm.createContext({ window, Intl, Date: TestDate, console, localStorage, ekoTrend: () => ({ line: '' }) })
  for (const f of ['static/dashboard/js/data/site.marsa.js', 'static/js/data-map.js', 'static/dashboard/js/reports/report-api.js',
    'static/dashboard/js/reports/templates/morning-report.js', 'static/dashboard/js/reports/templates/executive-monthly.js',
    'static/dashboard/js/reports/templates/utilities-water-gas.js', 'static/dashboard/js/reports/templates/energy-performance.js', 'static/dashboard/js/reports/render.js'])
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
    html: doc => window.EKO_RV.doc(E, doc),
    generate: () => window.EKO_R.generate(E, { templateId: 'morning-report', period: null, params: {} }),
  }
}
const day = (d, kwh) => ({ [d]: { '00:00': kwh, '01:00': kwh, '09:00': kwh } })
const payload = (extra = {}) => Object.assign({ hourly_energy: 42, peak_demand: 75, comfort_compliance: 100, total_water: 12,
  power_history: { Hourly_Energy_Consumption_his: { 2026: { November: Object.assign(day(20, 10), day(23, 20), day(24, 30), day(25, 40)) } } } }, extra)




// The totalizer as FIN keeps it, each hour's LAST reading (Total_Water_Consumption_last_his). NOW = 2026-11-25 10:00 site time (UTC).
const tot = (hours, unit = 'm3') => payload({ units: { Total_Water_Consumption_last_his: unit }, power_history: Object.assign(payload().power_history, {
  Total_Water_Consumption_last_his: { 2026: { November: { 24: { '23:00': 100 }, 25: hours } } } }) })
const full = { '00:00': 100.5, '01:00': 101, '02:00': 101.75, '03:00': 102, '04:00': 102.25, '05:00': 102.5, '06:00': 103, '07:00': 104, '08:00': 105.5, '09:00': 106, '10:00': 106.25 }
const table = (s, period = null) => s.figs('utilities-water-gas', period).doc.sections.find(x => x.id === 'waterHourly')
const rowsOf = sec => sec.widgets[0].rows.map(r => r.join(' | '))

test('each hour = its last totalizer reading − the previous hour\'s, across midnight; total when complete; unit from FIN', () => {
  const s = studio({ adnoc: true }); s.push(tot(full))
  const r = rowsOf(table(s))
  assert.equal(r.length, 12)                                                      // 00:00–01:00 … 10:00–11:00, then the total
  assert.equal(r[0], '00:00–01:00 | 0.5 | m³')                                    // 100.5 − yesterday 23:00's 100
  assert.equal(r[2], '02:00–03:00 | 0.75 | m³')
  assert.equal(r[8], '08:00–09:00 | 1.5 | m³')
  assert.equal(r[11], 'rpRow.total | 6.25 | m³')                                  // 106.25 − 100, never a sum of readings
})

test('a missing hour, the hour after it and a meter reset are dashes; no total then', () => {
  const h = Object.assign({}, full); delete h['03:00']                                   // 03:00 never reported
  for (const k of ['05:00', '06:00', '07:00', '08:00', '09:00', '10:00']) h[k] = full[k] - 100.5   // the meter restarted before 05:00
  const s = studio({ adnoc: true }); s.push(tot(h))
  const r = rowsOf(table(s))
  assert.equal(r[3], '03:00–04:00 | — | m³')                                      // no reading
  assert.equal(r[4], '04:00–05:00 | — | m³')                                      // 102.25 − 101.75 spans two hours: not one hour's use
  assert.equal(r[5], '05:00–06:00 | — | m³')                                      // a fall: reset, never negative
  assert.equal(r[6], '06:00–07:00 | 0.5 | m³')                                    // counting again from the restarted meter
  assert.equal(r[11], 'rpRow.total | — | m³')
})

test('report windows: the last 12 hours cross midnight with dates; the unit is whatever FIN names', () => {
  const s = studio({ adnoc: true }); s.push(tot(full, 'L'))
  const r = rowsOf(table(s, { kind: 'last', h: 12 }))
  assert.equal(r[0], '2026-11-24 23:00–00:00 | — | L')                           // 23:00 has no reading before it in the history
  assert.equal(r[1], '2026-11-25 00:00–01:00 | 0.5 | L')
})

test('no totalizer history: the section lists nothing; other projects have no hourly section', () => {
  const s = studio({ adnoc: true }); s.push(payload())
  assert.equal(table(s).widgets[0].rows.length, 0)
  const o = studio(); o.push(tot(full))
  assert.equal(table(o), undefined)
})

test('PDF and XLSX print the same hourly rows', () => {
  const s = studio({ adnoc: true }); s.push(tot(full))
  vm.runInContext(fs.readFileSync(new URL('../static/dashboard/js/reports/export.js', import.meta.url), 'utf8'), vm.createContext(Object.assign(s.window, { window: s.window, TextEncoder })))
  const quiet = console.info; console.info = () => {}
  try {
    const doc = s.figs('utilities-water-gas').doc, html = s.html(doc)
    assert.match(html, /rpS\.waterHourly/); assert.match(html, /<td>00:00–01:00<\/td><td class="tMonoS">0\.50<\/td><td>m³<\/td>/)
    const sheet = s.window.EKO_RX.workbookSheets({ data: s.site, lang: 'en', state: {}, t: k => k }, doc).find(x => x.rows.some(r => r[0] === '00:00–01:00'))
    assert.ok(sheet, 'an XLSX sheet carries the hourly rows')
    assert.equal(sheet.rows.find(r => r[0] === '00:00–01:00').slice(0, 3).join(' | '), '00:00–01:00 | 0.5 | m³')
  } finally { console.info = quiet }
})

test('only ADNOC asks the backend for the totalizer with each hour\'s last reading', async () => {
  const { build } = await import('esbuild')
  const src = new URL('../src', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
  const out = await build({ stdin: { contents: "export { toBackendSettings } from './lib/finSettings'", resolveDir: src, loader: 'ts' },
    alias: { '@': src }, bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent' })
  const mod = { exports: {} }; vm.runInNewContext(out.outputFiles[0].text, { module: mod, exports: mod.exports, Date, URL })
  const q = '/api/{project}/eval?expr=hisRead(@p:{project}:r:abc-1,2026-05-01..today()%2C%7B-limit%7D)'
  const adnoc = mod.exports.toBackendSettings({ dashboardSampleData: 'adnoc', finEndpoints: { Total_Water_Consumption_his: q } }).finEndpoints
  assert.equal(adnoc.Total_Water_Consumption_last_his, q); assert.equal(adnoc.Total_Water_Consumption_his, q)   // the dashboard's key is kept as it was
  assert.equal(mod.exports.toBackendSettings({ finEndpoints: { Total_Water_Consumption_his: q } }).finEndpoints.Total_Water_Consumption_last_his, undefined)
})

test('ADNOC Water Today = the same totalizer series: today\'s last reading − yesterday\'s 23:00, on dashboard and report alike', () => {
  const s = studio({ adnoc: true }); s.push(tot(full))
  assert.equal(s.site.metrics.waterTodayM3, 6.2)                                   // the Overview/Utilities card (trunc to 0.1): 106.25 − 100
  assert.equal(s.site.water.todayM3, 6.2)
  const q = console.info; console.info = () => {}
  try { assert.equal(s.figs('utilities-water-gas')['water.todayM3'].value, 6.2) } finally { console.info = q }
  const h = Object.assign({}, full); h['05:00'] = 2                                 // a reset today: the day is unknown, never a guess
  const r = studio({ adnoc: true }); r.push(tot(h))
  assert.equal(r.site.metrics.waterTodayM3, null)
})

test('mapped as "Water use per hour": the stored hourly values are used as they are, and Water Today is their sum', () => {
  const hourly = { '00:00': 0.5, '01:00': 0.25, '02:00': 0.75, '03:00': 0.5, '04:00': 0.5, '05:00': 0.25, '06:00': 1, '07:00': 1, '08:00': 1.5, '09:00': 0.5, '10:00': 0.25 }
  const s = studio({ adnoc: true })
  s.push(payload({ units: { Hourly_Water_Consumption_his: 'm³' }, power_history: Object.assign(payload().power_history, {
    Hourly_Water_Consumption_his: { 2026: { November: { 25: hourly } } } }) }))
  const q = console.info; console.info = () => {}
  try {
    const sec = s.figs('utilities-water-gas').doc.sections.find(x => x.id === 'waterHourly')
    const r = sec.widgets[0].rows.map(x => x.join(' | '))
    assert.equal(r[1], '01:00–02:00 | 0.25 | m³')                                 // not differenced
    assert.equal(r[11], 'rpRow.total | 7 | m³')
    assert.equal(s.site.metrics.waterTodayM3, 7)                                   // the dashboard sums the same hours
  } finally { console.info = q }
})

test('the [EKO report] log says which way the history was read and whether the readings fit it', () => {
  const s = studio({ adnoc: true }); s.push(tot({ '00:00': 0.5, '01:00': 0.25, '02:00': 0.75, '03:00': 0.5 }))   // hourly volumes mapped as a meter total
  let logged; const q = console.info; console.info = (...a) => { logged = a[1] }
  try { s.figs('utilities-water-gas') } finally { console.info = q }
  assert.match(logged.water.hourly.mappedAs, /Cumulative water meter/)
  assert.match(logged.water.hourly.hint, /Water use per hour/)
})

test('mapped as a meter total but falling overnight (not a meter): Water Today is a dash, never negative', () => {
  const s = studio({ adnoc: true }); s.push(payload({ units: { Total_Water_Consumption_last_his: 'm3' }, power_history: Object.assign(payload().power_history, {
    Total_Water_Consumption_last_his: { 2026: { November: { 24: { '23:00': 2 }, 25: { '10:00': 0.5 } } } } }) }))
  assert.equal(s.site.metrics.waterTodayM3, null)
})
