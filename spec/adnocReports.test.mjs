import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

/* ADNOC reports (window.EKO_ADNOC): no IAQ or gas, energy as the Energy page shows it, values without explanations.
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


const ids = doc => doc.sections.flatMap(s => s.widgets.flatMap(w => (w.figures || []).map(f => f.id)))
const oct = { October: { 15: { '00:00': 5, '01:00': 5, '09:00': 5 } } }
const adnocPayload = () => payload({ power_history: { Hourly_Energy_Consumption_his: { 2026: Object.assign(oct, payload().power_history.Hourly_Energy_Consumption_his[2026]) } } })

test('ADNOC morning report: no IAQ or gas; current consumption, month to date and previous month as the Energy page', () => {
  const s = studio({ adnoc: true })
  s.push(adnocPayload())
  const f = s.figs()
  const sum = a => (a || []).reduce((x, y) => x + (Number(y) || 0), 0)
  assert.ok(!ids(f.doc).some(id => /iaq|gas/i.test(id)), ids(f.doc).join())
  assert.ok(!f.doc.sections.some(x => x.id === 'gas'))
  assert.deepEqual([f['energy.currentKw'].value, f['energy.currentKw'].unit], [s.site.energyLanding.currentKw, 'kW'])
  assert.equal(f['energy.currentKw'].value, 42)
  assert.equal(f['energy.monthToDateKwh'].value, sum(s.site.power.zoneMTD))
  assert.equal(f['energy.monthToDateKwh'].value, 300)
  assert.equal(f['energy.prevMonthTotalKwh'].value, sum(s.site.power.zonePrevMonth))
  assert.equal(f['energy.prevMonthTotalKwh'].value, 15)
  assert.equal(f.doc.plain, true)
})

test('ADNOC utilities report is water only and titled so', () => {
  const s = studio({ adnoc: true })
  s.push(adnocPayload())
  const d = s.figs('utilities-water-gas').doc
  assert.equal(d.titleKey, 'rpT.utilitiesWater')
  assert.equal(d.sections.map(x => x.id).join(), 'water,waterHourly,leak,waterAlarms')
  assert.ok(!ids(d).some(id => /gas/i.test(id)))
})

test('ADNOC document prints values or a dash, no basis lines or missing-data reasons', () => {
  const s = studio({ adnoc: true, basis: {} })
  s.push(adnocPayload())
  const html = s.html(s.figs().doc)
  assert.ok(!/rpbasis|rpwhy|rpWhy\.|rpMiss\.|rpNarr\.off|rpDQ\.rule/.test(html), html.match(/(rpbasis|rpwhy|rpWhy\.\w+|rpMiss\.\w+|rpNarr\.off|rpDQ\.rule).{0,80}/)?.[0])
  assert.ok(html.includes('—'))
})

test('other projects keep the full templates and explanations', () => {
  const s = studio()
  s.push(payload())
  const f = s.figs()
  assert.ok(ids(f.doc).includes('metrics.iaq'))
  assert.ok(f.doc.sections.some(x => x.id === 'gas'))
  assert.equal(f.doc.plain, false)
  assert.equal(s.figs('utilities-water-gas').doc.titleKey, 'rpT.utilities')
  assert.ok(/rpbasis/.test(s.html(f.doc)))
})

/* CO2 today for ADNOC: the Carbon point (kg/h) read from its history, hour means summed over today */
const hrs = (kg, skip = []) => Object.fromEntries(Array.from({ length: 10 }, (_, h) => [String(h).padStart(2, '0') + ':00', skip.includes(h) ? null : kg]))
const withCarbon = (unit, hours) => { const p = adnocPayload(); p.power_history.Carbon_Emissions_his = { 2026: { November: { 25: hours } } }; p.units = { Carbon_Emissions_his: unit }; return p }

test('ADNOC CO2 today: kg/h hour means over 00:00 to now, as kg', () => {
  const s = studio({ adnoc: true })
  s.push(withCarbon('kg/h', hrs(2)))                              // NOW is 10:00 site time: ten full hours × 2 kg
  const f = s.figs()['derived.co2TodayT']
  assert.deepEqual([f.value, f.unit], [20, 'kg CO₂'])
  const ep = s.figs('energy-performance').doc.sections.find(x => x.id === 'period').widgets[0].figures.find(x => x.id === 'derived.co2TodayT')
  assert.equal(ep.value, 20)
})

test('ADNOC CO2 today: a missing hour, a non-rate unit or no history is a dash, never a smaller sum', () => {
  for (const p of [withCarbon('kg/h', hrs(2, [5])), withCarbon('kg', hrs(2)), adnocPayload()]) {
    const s = studio({ adnoc: true }); s.push(p)
    assert.equal(s.figs()['derived.co2TodayT'].value, null)
  }
})

test('other projects keep CO2 today as kWh × emission factor', () => {
  const s = studio(); s.push(withCarbon('kg/h', hrs(2)))
  assert.equal(s.figs()['derived.co2TodayT'].value, 48)             // 120 kWh × 0.4, the Carbon history is not used
})

test('only an ADNOC project asks the backend for the Carbon point history', async () => {
  const { build } = await import('esbuild')
  const src = new URL('../src', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
  const out = await build({ stdin: { contents: "export { toBackendSettings } from './lib/finSettings'", resolveDir: src, loader: 'ts' },
    alias: { '@': src }, bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent' })
  const mod = { exports: {} }; vm.runInNewContext(out.outputFiles[0].text, { module: mod, exports: mod.exports, Date, URL })
  const live = { carbon: 'p:{project}:r:310b4257-cb86227f' }
  const adnoc = mod.exports.toBackendSettings({ dashboardSampleData: 'adnoc', finLivePoints: live })
  assert.match(adnoc.finEndpoints.Carbon_Emissions_his, /hisRead\(@p:\{project\}:r:310b4257-cb86227f,/)
  assert.equal((mod.exports.toBackendSettings({ finLivePoints: live }).finEndpoints || {}).Carbon_Emissions_his, undefined)
  assert.equal((mod.exports.toBackendSettings({ dashboardSampleData: 'medical', finLivePoints: live }).finEndpoints || {}).Carbon_Emissions_his, undefined)
})

test('power factor: the latest Power factor reading, two decimals; tank autonomy: the Days of autonomy point', () => {
  const s = studio({ adnoc: true })
  s.push(payload({ power_factor: 0.93, water_autonomy_days: 4.5, water_tank_fill: 50, water_tank_capacity: 96 }))
  const f = s.figs()
  assert.deepEqual([f['metrics.pfNow'].value, f['metrics.pfNow'].fmt], [0.93, '0.93'])
  assert.equal(f['derived.waterAutonomyDays'].value, 4.5)
  assert.equal(f['water.tankVolumeM3'].value, 48)
  const none = studio({ adnoc: true }); none.push(payload({ power_factor: 'n/a' }))
  assert.equal(none.figs()['metrics.pfNow'].value, null)
})

/* Energy performance (ADNOC): Energy Today from FIN's daily kWh point when no history covers today; "Carbon emission" = CO₂ Today */
const ep = (s, period = null) => { const q = console.info; console.info = () => {}; try { return s.figs('energy-performance', period) } finally { console.info = q } }
const noHistory = extra => payload(Object.assign({ power_history: {} }, extra))

test('ADNOC Energy Today: the "Energy today" FIN point (kWh; MWh × 1000) when no history covers today; never current kW', () => {
  const s = studio({ adnoc: true }); s.push(noHistory({ daily_energy: 512.3 }))
  const f = ep(s)
  assert.deepEqual([f['metrics.energyTodayMwh'].value, f['metrics.energyTodayMwh'].unit], [512.3, 'kWh'])
  assert.notEqual(f['metrics.energyTodayMwh'].value, s.site.energyLanding.currentKw)
  const mwh = studio({ adnoc: true }); mwh.push(noHistory({ daily_energy: 0.5, units: { daily_energy: 'MWh' } }))
  assert.equal(ep(mwh)['metrics.energyTodayMwh'].value, 500)
  const hist = studio({ adnoc: true }); hist.push(payload({ daily_energy: 999 }))            // today's hourly history exists: it stays the source
  assert.equal(ep(hist)['metrics.energyTodayMwh'].value, 120)
})

test('ADNOC "Carbon emission" card is the CO₂ Today figure (kg CO₂), and the month cards are the Energy page\'s', () => {
  const s = studio({ adnoc: true }); s.push(withCarbon('kg/h', hrs(2)))
  const f = ep(s)
  assert.deepEqual([f['derived.co2WindowKg'].value, f['derived.co2WindowKg'].unit, f['derived.co2WindowKg'].labelKey], [20, 'kg CO₂', 'pwCarbon'])
  assert.equal(f['derived.co2WindowKg'].value, f['derived.co2TodayT'].value)
  assert.equal(f['derived.co2MtdT'], undefined)
  assert.equal(f['energy.monthToDateKwh'].value, 300); assert.equal(f['energy.prevMonthTotalKwh'].value, 15)
})

test('ADNOC Energy performance: missing data is a dash', () => {
  const s = studio({ adnoc: true }); s.push(noHistory({}))
  const f = ep(s)
  assert.equal(f['metrics.energyTodayMwh'].fmt, '—'); assert.equal(f['derived.co2WindowKg'].fmt, '—')
})

test('ADNOC Energy performance preview, PDF and XLSX carry the same Energy Today and Carbon emission', () => {
  const s = studio({ adnoc: true }); s.push(withCarbon('kg/h', hrs(2))); s.push(Object.assign(withCarbon('kg/h', hrs(2)), { daily_energy: 512.3, power_history: Object.assign(withCarbon('kg/h', hrs(2)).power_history, { Hourly_Energy_Consumption_his: {} }) }))
  vm.runInContext(fs.readFileSync(new URL('../static/dashboard/js/reports/export.js', import.meta.url), 'utf8'), vm.createContext(Object.assign(s.window, { window: s.window, TextEncoder })))
  const doc = ep(s).doc, html = s.html(doc)
  assert.match(html, /kEnergyToday<\/span>\s*<span class="rpfval"><b class="tMono">512\.3<\/b>/)
  assert.match(html, /pwCarbon<\/span>\s*<span class="rpfval"><b class="tMono">20\.0<\/b><span class="rpfunit">kg CO₂/)
  const rows = s.window.EKO_RX.workbookSheets({ data: s.site, lang: 'en', state: {}, t: k => k }, doc)[0].rows.map(r => r.slice(0, 3).join(' | '))
  assert.ok(rows.includes('kEnergyToday | 512.3 | kWh'), rows.join('\n')); assert.ok(rows.includes('pwCarbon | 20 | kg CO₂'))
})

test('other projects: Energy performance keeps carbon month to date and ignores the daily energy point', () => {
  const s = studio(); s.push(noHistory({ daily_energy: 512.3 }))
  const f = ep(s)
  assert.equal(f['derived.co2WindowKg'], undefined); assert.ok('derived.co2MtdT' in f)
  assert.equal(f['metrics.energyTodayMwh'].value, null)
})
