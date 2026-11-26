import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

/* Energy Waste and Energy Cost by period (ADNOC): the four waste points' daily Saving history, data-map.js savingDays + EKO_SAVING.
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



const S = s => s.window.EKO_SAVING
const one = (v, h = '00:00') => ({ [h]: v })
const saving = (extra = {}) => payload({ ...extra, power_history: Object.assign(payload().power_history, {
  energy_loss_idle_his: { 2026: { October: { 30: one(7) }, November: { 24: one(5), 25: one(10) } } },
  energy_loss_hvac_his: { 2026: { November: { 24: Object.assign(one(1), one(3, '23:00')), 25: one(2) } } },   // collected twice on the 24th: the day's last reading, 3
  energy_loss_pf_his: { 2026: { November: { 25: one(1) } } },
  energy_loss_imbalance_his: { 2026: { November: { 25: one(1) } } },
}) })

test('periods: Day is today; 1 Month from the 1st; 6 Months from the 1st five months back; Custom inclusive and checked', () => {
  const s = studio({ adnoc: true }), r = S(s).range
  assert.equal(JSON.stringify(r('day', '2026-11-26')), '{"from":"2026-11-26","to":"2026-11-26"}')
  assert.equal(JSON.stringify(r('month1', '2026-11-26')), '{"from":"2026-11-01","to":"2026-11-26"}')   // November 1–26, not 30 days back
  assert.equal(JSON.stringify(r('month6', '2026-11-26')), '{"from":"2026-06-01","to":"2026-11-26"}')
  assert.equal(JSON.stringify(r('month6', '2026-02-10')), '{"from":"2025-09-01","to":"2026-02-10"}')   // across a year
  assert.equal(JSON.stringify(r('month1', '2026-03-31')), '{"from":"2026-03-01","to":"2026-03-31"}')
  assert.equal(JSON.stringify(r('custom', '2026-11-26', '2026-10-30', '2026-11-24')), '{"from":"2026-10-30","to":"2026-11-24"}')
  assert.equal(r('custom', '2026-11-26', '2026-11-24', '2026-10-30'), null)                              // start after end
  assert.equal(r('custom', '2026-11-26', '', '2026-11-24'), null)
})

test('daily Saving summed per point per day, then over the period; cost = kWh × 0.3', () => {
  const s = studio({ adnoc: true }); s.push(saving())
  const sd = s.site.energyLanding.savingDays, t = p => S(s).total(sd, S(s).range(p, sd.today, '2026-10-30', '2026-11-24'))
  assert.equal(sd.today, '2026-11-25'); assert.equal(sd.points, 4)
  assert.equal(JSON.stringify(t('day')), '{"kwh":14,"cost":4.2,"days":1,"withData":1,"complete":1}')
  assert.equal(JSON.stringify(t('month1')), '{"kwh":22,"cost":6.6,"days":25,"withData":2,"complete":1}')     // 24th: idle 5 + HVAC 3, two points
  assert.equal(JSON.stringify(t('month6')), '{"kwh":29,"cost":8.7,"days":178,"withData":3,"complete":1}')
  assert.equal(JSON.stringify(t('custom')), '{"kwh":15,"cost":4.5,"days":26,"withData":2,"complete":0}')
})

test('no reading in the period is a dash, not 0; a future end stops at today', () => {
  const s = studio({ adnoc: true }); s.push(saving())
  const sd = s.site.energyLanding.savingDays
  assert.equal(JSON.stringify(S(s).total(sd, { from: '2026-09-01', to: '2026-09-30' })), '{"kwh":null,"cost":null,"days":30,"withData":0,"complete":0}')
  assert.equal(S(s).total(sd, { from: '2026-11-25', to: '2026-12-31' }).days, 1)
})

test('without the Saving history there is no period data and the live waste totals stay as they were', () => {
  const s = studio({ adnoc: true }); s.push(payload({ energy_loss_idle: 4, cost_impact_idle: 9 }))
  assert.equal(s.site.energyLanding.savingDays, null)
})

test('the backend is asked for the four waste points history for ADNOC only', async () => {
  const { build } = await import('esbuild')
  const src = new URL('../src', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
  const out = await build({ stdin: { contents: "export { toBackendSettings } from './lib/finSettings'", resolveDir: src, loader: 'ts' },
    alias: { '@': src }, bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent' })
  const mod = { exports: {} }; vm.runInNewContext(out.outputFiles[0].text, { module: mod, exports: mod.exports, Date, URL })
  const live = { energy_loss_idle: 'p:{project}:r:aaa-1', energy_loss_hvac: 'p:{project}:r:bbb-2', energy_loss_pf: 'p:{project}:r:ccc-3', energy_loss_imbalance: 'p:{project}:r:ddd-4' }
  const his = mod.exports.toBackendSettings({ dashboardSampleData: 'adnoc', finLivePoints: live }).finEndpoints
  assert.match(his.energy_loss_idle_his, /hisRead\(@p:\{project\}:r:aaa-1,/)
  assert.match(his.energy_loss_imbalance_his, /hisRead\(@p:\{project\}:r:ddd-4,/)
  const other = mod.exports.toBackendSettings({ finLivePoints: live }).finEndpoints || {}
  assert.equal(Object.keys(other).some(k => k.startsWith('energy_loss_')), false)
})

test('Energy Waste & Risk renders the period selector and both blocks; dates for Custom; a reversed range says so', () => {
  const s = studio({ adnoc: true }); s.push(saving())
  vm.runInContext(fs.readFileSync(new URL('../static/dashboard/js/components/widgets.js', import.meta.url), 'utf8'), vm.createContext(Object.assign(s.window, { window: s.window })))
  const html = state => s.window.EKO_C.energyModPanel({ data: s.site, lang: 'en', state, t: (k, v) => k + (v ? JSON.stringify(v) : '') })
  const day = html({})
  assert.match(day, /data-act="ewPeriod" data-v="day"/); assert.match(day, /data-on="true" data-act="ewPeriod" data-v="day"/)
  assert.match(day, /ewWaste<\/i><span class="ewrtot tMonoS">14\.0 kWh/)
  assert.match(day, /ewCost<\/i><span class="ewrtot tMonoS">4\.2 AED/)
  const month = html({ ewPeriod: 'month1' })
  assert.match(month, /22\.0 kWh/); assert.match(month, /6\.6 AED/); assert.match(month, /ewCover\{&quot;n&quot;:1,&quot;d&quot;:25\}/)
  const custom = html({ ewPeriod: 'custom', ewFrom: '2026-11-24', ewTo: '2026-10-30' })
  assert.match(custom, /type="date"[^>]*data-f="from"/); assert.match(custom, /ewBadRange/)
  const none = studio({ adnoc: true }); none.push(payload())
  vm.runInContext(fs.readFileSync(new URL('../static/dashboard/js/components/widgets.js', import.meta.url), 'utf8'), vm.createContext(Object.assign(none.window, { window: none.window })))
  assert.doesNotMatch(none.window.EKO_C.energyModPanel({ data: none.site, lang: 'en', state: {}, t: k => k }), /ewPeriod/)
})

/* Reports: Energy Cost from the Saving history over the REPORT's window; Power Factor from the power_factor mapping */
const load = (s, f) => vm.runInContext(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), vm.createContext(Object.assign(s.window, { window: s.window, TextEncoder })), { filename: f })
const quiet = fn => { const info = console.info; console.info = () => {}; try { return fn() } finally { console.info = info } }

test('ADNOC report Energy Cost = Saving over the report window × 0.3, whatever period the dashboard shows', () => {
  const s = studio({ adnoc: true }); s.push(saving({ power_factor: 0.93 }))
  quiet(() => {
    const f = s.figs()                                                   // Morning report, today
    assert.deepEqual([f['derived.energyCostTodayAed'].value, f['derived.energyCostTodayAed'].unit, f['derived.energyCostTodayAed'].labelKey], [4.2, 'AED', 'rpF.energyCostToday'])
    assert.equal(s.figs('morning-report', { kind: 'month' })['derived.energyCostTodayAed'].value, 6.6)
    assert.equal(s.figs('morning-report', { kind: 'month' })['derived.energyCostTodayAed'].labelKey, 'rpF.energyCostMtd')
    assert.equal(s.figs('morning-report', { kind: 'prevMonth' })['derived.energyCostTodayAed'].value, 2.1)   // October: 7 kWh
    assert.equal(s.figs('morning-report', { kind: 'week' })['derived.energyCostTodayAed'].value, 6.6)        // Mon 23 → Wed 25
    assert.equal(s.figs('executive-monthly')['derived.energyCostMtdAed'].value, 6.6)
    assert.equal(s.figs('energy-performance')['derived.wasteAedMtd'].value, 6.6)
  })
})

test('ADNOC report Power Factor is the latest power_factor reading at two decimals, and follows the next reading', () => {
  const s = studio({ adnoc: true }); s.push(saving({ power_factor: 0.93 }))
  quiet(() => {
    assert.equal(s.figs()['metrics.pfNow'].fmt, '0.93')
    assert.equal(s.figs('energy-performance')['metrics.pfNow'].fmt, '0.93')
    s.push(saving({ power_factor: 0.876 }))
    assert.equal(s.figs()['metrics.pfNow'].fmt, '0.87')                      // the report's truncation, as every figure
  })
})

test('ADNOC report without Saving history or a PF reading prints a dash; other projects keep kWh × tariff', () => {
  const s = studio({ adnoc: true }); s.push(payload())
  quiet(() => {
    const f = s.figs()
    assert.equal(f['derived.energyCostTodayAed'].value, null)
    assert.equal(f['metrics.pfNow'].value, null)
    assert.equal(f['derived.energyCostTodayAed'].fmt, '—')
  })
  const other = studio(); other.push(saving({ power_factor: 0.93 }))
  assert.equal(other.figs()['derived.energyCostTodayAed'].value, 36)     // 120 kWh × 0.3 tariff, the Saving history is not used
})

test('PDF and XLSX print the same prepared figures', () => {
  const s = studio({ adnoc: true }); s.push(saving({ power_factor: 0.93 }))
  load(s, 'static/dashboard/js/reports/export.js')
  quiet(() => {
    const doc = s.figs().doc, html = s.html(doc)
    assert.match(html, /rpF\.energyCostToday<\/span>\s*<span class="rpfval"><b class="tMono">4\.2<\/b>/)
    assert.match(html, /kPfNow<\/span>\s*<span class="rpfval"><b class="tMono">0\.93<\/b>/)
    const figs = s.window.EKO_RX.workbookSheets({ data: s.site, lang: 'en', state: {}, t: k => k }, doc)[0].rows
    assert.ok(figs.some(r => r[0] === 'rpF.energyCostToday' && r[1] === 4.2), JSON.stringify(figs))
    assert.ok(figs.some(r => r[0] === 'kPfNow' && r[1] === 0.93))
  })
})
