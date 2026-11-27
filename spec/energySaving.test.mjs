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
const head = ({ kwh, cost, days, withData, complete }) => ({ kwh, cost, days, withData, complete })   // the combined figures, without byPoint
const one = (v, h = '00:00') => ({ [h]: v })
const saving = (extra = {}) => payload({ ...extra, power_history: Object.assign(payload().power_history, {
  energy_saving_idle_his: { 2026: { October: { 30: one(7) }, November: { 24: one(5), 25: one(10) } } },
  energy_saving_hvac_his: { 2026: { November: { 24: Object.assign(one(1), one(3, '23:00')), 25: one(2) } } },   // collected twice on the 24th: the day's last reading, 3
  energy_saving_pf_his: { 2026: { November: { 25: one(1) } } },
  energy_saving_imbalance_his: { 2026: { November: { 25: one(1) } } },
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
  const sd = s.site.energyLanding.savingDays, t = p => head(S(s).total(sd, S(s).range(p, sd.today, '2026-10-30', '2026-11-24')))
  assert.equal(sd.today, '2026-11-25'); assert.equal(sd.points, 4)
  assert.equal(JSON.stringify(t('day')), '{"kwh":14,"cost":4.2,"days":1,"withData":1,"complete":1}')
  assert.equal(JSON.stringify(t('month1')), '{"kwh":22,"cost":6.6,"days":25,"withData":2,"complete":1}')     // 24th: idle 5 + HVAC 3, two points
  assert.equal(JSON.stringify(t('month6')), '{"kwh":29,"cost":8.7,"days":178,"withData":3,"complete":1}')
  assert.equal(JSON.stringify(t('custom')), '{"kwh":15,"cost":4.5,"days":26,"withData":2,"complete":0}')
})

test('no reading in the period is a dash, not 0; a future end stops at today', () => {
  const s = studio({ adnoc: true }); s.push(saving())
  const sd = s.site.energyLanding.savingDays
  assert.equal(JSON.stringify(head(S(s).total(sd, { from: '2026-09-01', to: '2026-09-30' }))),'{"kwh":null,"cost":null,"days":30,"withData":0,"complete":0}')
  assert.equal(S(s).total(sd, { from: '2026-11-25', to: '2026-12-31' }).days, 1)
})

/* Phase 2: each point's own Saving and Cost Impact over the same period as the combined figures */
const pts = t => JSON.stringify(t.byPoint)
const span = (s, p, from, to) => { const sd = s.site.energyLanding.savingDays; return S(s).total(sd, S(s).range(p, sd.today, from, to)) }

test('Week is Monday to today: midweek, on a Monday, on a Sunday, across a month and a year', () => {
  const r = studio({ adnoc: true }).window.EKO_SAVING.range
  assert.equal(JSON.stringify(r('week', '2026-11-25')), '{"from":"2026-11-23","to":"2026-11-25"}')   // Wednesday
  assert.equal(JSON.stringify(r('week', '2026-11-23')), '{"from":"2026-11-23","to":"2026-11-23"}')   // Monday: one day
  assert.equal(JSON.stringify(r('week', '2026-11-29')), '{"from":"2026-11-23","to":"2026-11-29"}')   // Sunday ends the week
  assert.equal(JSON.stringify(r('week', '2026-12-02')), '{"from":"2026-11-30","to":"2026-12-02"}')
  assert.equal(JSON.stringify(r('week', '2027-01-01')), '{"from":"2026-12-28","to":"2027-01-01"}')
})

test('each point keeps its own daily Saving; the combined day is their sum', () => {
  const s = studio({ adnoc: true }); s.push(saving())
  const sd = s.site.energyLanding.savingDays
  const J = JSON.stringify   // vm objects: compare as JSON, as the tests above do
  assert.equal(J(sd.metrics), J(['energy_saving_idle', 'energy_saving_hvac', 'energy_saving_pf', 'energy_saving_imbalance']))
  assert.equal(J(sd.days['2026-11-25']), J({ kwh: 14, n: 4, pts: { energy_saving_idle: 10, energy_saving_hvac: 2, energy_saving_pf: 1, energy_saving_imbalance: 1 } }))
  assert.equal(J(sd.days['2026-11-24']), J({ kwh: 8, n: 2, pts: { energy_saving_idle: 5, energy_saving_hvac: 3 } }))   // HVAC twice that day: its last reading, once
})

test('every period: the four points over the same range, each with cost = its kWh × 0.3, summing to the combined figure', () => {
  const s = studio({ adnoc: true }); s.push(saving())
  const P = (idle, hvac, pf, imb) => JSON.stringify({ energy_saving_idle: idle, energy_saving_hvac: hvac, energy_saving_pf: pf, energy_saving_imbalance: imb })
  const k = (kwh, cost, withData) => ({ kwh, cost, withData })
  const day = span(s, 'day')
  assert.equal(pts(day), P(k(10, 3, 1), k(2, 0.6, 1), k(1, 0.3, 1), k(1, 0.3, 1)))
  assert.deepEqual([day.kwh, day.cost], [14, 4.2])
  const week = span(s, 'week')                                                         // Mon 23 → Wed 25
  assert.equal(pts(week), P(k(15, 4.5, 2), k(5, 1.5, 2), k(1, 0.3, 1), k(1, 0.3, 1)))
  assert.deepEqual([week.kwh, week.cost, week.days, week.withData, week.complete], [22, 6.6, 3, 2, 1])
  assert.equal(pts(span(s, 'month1')), pts(week))                                      // nothing else in November yet
  const six = span(s, 'month6')                                                        // reaches back to 30 October
  assert.equal(pts(six), P(k(22, 6.6, 3), k(5, 1.5, 2), k(1, 0.3, 1), k(1, 0.3, 1)))
  assert.deepEqual([six.kwh, six.cost], [29, 8.7])
  for (const t of [day, week, six]) assert.equal(Object.values(t.byPoint).reduce((a, p) => a + p.kwh, 0), t.kwh)   // no point counted twice
})

test('Custom: a point with no reading in the range is null (a dash), never 0, and the others still count', () => {
  const s = studio({ adnoc: true }); s.push(saving())
  const c = span(s, 'custom', '2026-10-30', '2026-11-24')
  assert.equal(pts(c), JSON.stringify({ energy_saving_idle: { kwh: 12, cost: 3.6, withData: 2 }, energy_saving_hvac: { kwh: 3, cost: 0.9, withData: 1 },
    energy_saving_pf: { kwh: null, cost: null, withData: 0 }, energy_saving_imbalance: { kwh: null, cost: null, withData: 0 } }))
  assert.deepEqual([c.kwh, c.cost, c.complete], [15, 4.5, 0])
  assert.equal(S(s).range('custom', '2026-11-25', '2026-11-24', '2026-10-30'), null)   // a reversed range has no total to show
})

test('a point FIN answered with no history: listed, null for every period, and the days are partial', () => {
  const s = studio({ adnoc: true })
  s.push(payload({ power_history: Object.assign(payload().power_history, {
    energy_saving_idle_his: { 2026: { November: { 25: one(7) } } }, energy_saving_hvac_his: {}, energy_saving_pf_his: {}, energy_saving_imbalance_his: {} }) }))
  const sd = s.site.energyLanding.savingDays, d = span(s, 'day')
  assert.equal(sd.points, 4)
  assert.deepEqual([d.kwh, d.cost, d.withData, d.complete], [7, 2.1, 1, 0])           // "0 of 1 days with every point reported"
  assert.equal(JSON.stringify(d.byPoint.energy_saving_hvac), '{"kwh":null,"cost":null,"withData":0}')
})

test('a reading is filed on the day FIN stamped it, in the backend\'s own history shape: 12:01 am on the 25th is the 25th', () => {
  const s = studio({ adnoc: true })
  const fin = (day, hour, v) => ({ 2026: { november: { ['november ' + day]: { [hour]: String(v) } } } })
  s.push(payload({ power_history: Object.assign(payload().power_history, {
    energy_saving_idle_his: { 2026: { november: Object.assign(fin(24, '11 pm', 5)[2026].november, fin(25, '12 am', 7)[2026].november) } } }) }))
  const sd = s.site.energyLanding.savingDays
  assert.deepEqual(Object.keys(sd.days).sort(), ['2026-11-24', '2026-11-25'])
  assert.equal(sd.days['2026-11-25'].pts.energy_saving_idle, 7)                          // not moved to the 24th
  assert.equal(sd.days['2026-11-24'].pts.energy_saving_idle, 5)
  assert.equal(span(s, 'day').byPoint.energy_saving_idle.kwh, 7)
})

test('without the Saving history there is no period data and the live waste totals stay as they were', () => {
  const s = studio({ adnoc: true }); s.push(payload({ energy_loss_idle: 4, cost_impact_idle: 9 }))
  assert.equal(s.site.energyLanding.savingDays, null)
})

/* Energy Saving reads only its four dedicated history mappings: never derived from, or filled by, the Energy Waste points */
const ts = async () => {
  const { build } = await import('esbuild')
  const src = new URL('../src', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
  const out = await build({ stdin: { contents: "export * from './lib/finMappingCatalog'; export { toBackendSettings } from './lib/finSettings'", resolveDir: src, loader: 'ts' },
    alias: { '@': src }, bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent' })
  const mod = { exports: {} }; vm.runInNewContext(out.outputFiles[0].text, { module: mod, exports: mod.exports, Date, URL })
  return mod.exports
}
const WASTE_LIVE = { energy_loss_idle: 'p:{project}:r:aaa-1', energy_loss_hvac: 'p:{project}:r:bbb-2', energy_loss_pf: 'p:{project}:r:ccc-3', energy_loss_imbalance: 'p:{project}:r:ddd-4' }
const hisOf = id => `/api/{project}/eval?expr=hisRead(@p:{project}:r:${id},2026-06-01..today()%2C%7B-limit%7D)`

test('backend: the Energy Waste points never become Energy Saving history, for ADNOC or any project', async () => {
  const c = await ts()
  for (const settings of [{ dashboardSampleData: 'adnoc', finLivePoints: WASTE_LIVE }, { finLivePoints: WASTE_LIVE },
    { dashboardSampleData: 'adnoc', finLivePoints: WASTE_LIVE, finEndpoints: { energy_loss_idle_his: hisOf('aaa-1') } }]) {
    const his = c.toBackendSettings(settings).finEndpoints || {}
    assert.equal(Object.keys(his).filter(k => k.startsWith('energy_saving_')).length, 0, JSON.stringify(settings))
    assert.ok(!Object.entries(his).some(([k, v]) => k !== 'energy_loss_idle_his' && /r:(aaa-1|bbb-2|ccc-3|ddd-4)/.test(v)), 'no history read of a waste point was added')
  }
  // ADNOC still reads its Carbon point's history, as before
  assert.match(c.toBackendSettings({ dashboardSampleData: 'adnoc', finLivePoints: { ...WASTE_LIVE, carbon: 'p:{project}:r:co2-1' } }).finEndpoints.Carbon_Emissions_his, /r:co2-1,/)
})

test('backend: the four Energy Saving mappings pass as the project saved them, beside the untouched Waste mapping', async () => {
  const c = await ts()
  const own = { energy_saving_hvac_his: hisOf('s-hvac'), energy_saving_idle_his: hisOf('s-idle'), energy_saving_imbalance_his: hisOf('s-imb'), energy_saving_pf_his: hisOf('s-pf') }
  for (const extra of [{ dashboardSampleData: 'adnoc' }, {}]) {
    const out = c.toBackendSettings({ ...extra, finLivePoints: WASTE_LIVE, finEndpoints: own })
    for (const [k, v] of Object.entries(own)) assert.equal(out.finEndpoints[k], v)
    assert.equal(JSON.stringify(out.finLivePoints), JSON.stringify(WASTE_LIVE))
  }
})

test('dashboard: Energy Waste readings and Waste history never fill Energy Saving', () => {
  const s = studio({ adnoc: true })
  // live Waste values, and their history under the old Waste-derived keys: none of it is Energy Saving
  s.push(payload({ energy_loss_idle: 7, energy_loss_hvac: 3, energy_loss_pf: 1, energy_loss_imbalance: 2, cost_impact_idle: 9,
    power_history: Object.assign(payload().power_history, { energy_loss_idle_his: { 2026: { November: { 25: one(7) } } }, energy_loss_hvac_his: { 2026: { November: { 25: one(3) } } } }) }))
  assert.equal(s.site.energyLanding.savingDays, null)
  const h = panel(s)({})
  for (const name of ['esHvac', 'esIdle', 'esImb', 'esPf']) assert.equal(cells(card(h, name)), 'esSaving -- kWh | costLbl -- AED', name)
  assert.doesNotMatch(h, /wasteLbl|ewrTotalWaste|7\.0 kWh|3\.0 kWh|9\.00/)              // no Waste reading anywhere as a Saving value
})

test('dashboard: a missing Energy Saving mapping is a dash for that metric, never its Waste value', () => {
  const s = studio({ adnoc: true })
  s.push(payload({ energy_loss_idle: 70, energy_loss_hvac: 30, energy_loss_pf: 11, energy_loss_imbalance: 22, cost_impact_pf: 5, cost_impact_imbalance: 6,
    power_history: Object.assign(payload().power_history, {
      energy_saving_idle_his: { 2026: { November: { 25: one(4) } } }, energy_saving_hvac_his: { 2026: { November: { 25: one(2) } } } }) }))
  const sd = s.site.energyLanding.savingDays
  assert.equal(JSON.stringify(sd.metrics), JSON.stringify(['energy_saving_idle', 'energy_saving_hvac']))
  const h = panel(s)({})
  assert.equal(cells(card(h, 'esIdle')), 'esSaving 4.0 kWh | costLbl 1.20 AED')       // its own history, not the live 70
  assert.equal(cells(card(h, 'esHvac')), 'esSaving 2.0 kWh | costLbl 0.60 AED')
  assert.equal(cells(card(h, 'esPf')), 'esSaving -- kWh | costLbl -- AED')            // unmapped: not 11 kWh / 5 AED
  assert.equal(cells(card(h, 'esImb')), 'esSaving -- kWh | costLbl -- AED')
  assert.match(h, /esTotal<\/i><span class="ewrtot tMonoS">6\.0 kWh/)                  // 4 + 2 only
})

test('Energy Saving renders the period selector and the totals; dates for Custom; a reversed range says so', () => {
  const s = studio({ adnoc: true }); s.push(saving())
  vm.runInContext(fs.readFileSync(new URL('../static/dashboard/js/components/widgets.js', import.meta.url), 'utf8'), vm.createContext(Object.assign(s.window, { window: s.window })))
  const html = state => s.window.EKO_C.energyModPanel({ data: s.site, lang: 'en', state, t: (k, v) => k + (v ? JSON.stringify(v) : '') })
  const day = html({})
  assert.match(day, /data-act="ewPeriod" data-v="day"/); assert.match(day, /data-on="true" data-act="ewPeriod" data-v="day"/)
  assert.match(day, /esTotal<\/i><span class="ewrtot tMonoS">14\.0 kWh/)
  assert.match(day, /esTotalCost<\/i><span class="ewrtot tMonoS">4\.20 AED/)
  const month = html({ ewPeriod: 'month1' })
  assert.match(month, /22\.0 kWh/); assert.match(month, /6\.60 AED/); assert.match(month, /ewCover\{&quot;n&quot;:1,&quot;d&quot;:25\}/)
  const custom = html({ ewPeriod: 'custom', ewFrom: '2026-11-24', ewTo: '2026-10-30' })
  assert.match(custom, /type="date"[^>]*data-f="from"/); assert.match(custom, /ewBadRange/)
  const none = studio({ adnoc: true }); none.push(payload())
  vm.runInContext(fs.readFileSync(new URL('../static/dashboard/js/components/widgets.js', import.meta.url), 'utf8'), vm.createContext(Object.assign(none.window, { window: none.window })))
  assert.match(none.window.EKO_C.energyModPanel({ data: none.site, lang: 'en', state: {}, t: k => k }), /data-act="ewPeriod" data-v="custom"/)   // no history: still the selector
})

/* Phase 3: the four cards follow the period; the live Energy Waste panel stays for a project without the Saving history */
const panel = (s, lang = 'en') => {
  vm.runInContext(fs.readFileSync(new URL('../static/dashboard/js/components/widgets.js', import.meta.url), 'utf8'), vm.createContext(Object.assign(s.window, { window: s.window })))
  return state => s.window.EKO_C.energyModPanel({ data: s.site, lang, state, t: (k, v) => k + (v ? JSON.stringify(v) : '') })
}
const card = (html, name) => (html.match(new RegExp(`<span class="optname">${name}</span>[\\s\\S]*?</article>`)) || [''])[0]
const cells = c => [...c.matchAll(/<i class="optlbl">(\w+)<\/i><b class="tMonoS">([^<]*)<span> (\w+)/g)].map(m => `${m[1]} ${m[2]} ${m[3]}`).join(' | ')

test('five periods, Day first and selected; Week sits between Day and 1 Month', () => {
  const s = studio({ adnoc: true }); s.push(saving())
  const day = panel(s)({})
  assert.deepEqual([...day.matchAll(/data-act="ewPeriod" data-v="(\w+)"/g)].map(m => m[1]), ['day', 'week', 'month1', 'month6', 'custom'])
  assert.equal([...day.matchAll(/data-on="true" data-act="ewPeriod"/g)].length, 1)
  assert.match(day, /class="row segbox ewseg"/)
  assert.ok(day.indexOf('ewseg') < day.indexOf('optgrid'), 'the selector is at the top of the section, above the cards')
})

test('the four cards show each point\'s Saving (1 place) and Cost Impact (2 places) for the picked period', () => {
  const s = studio({ adnoc: true }); s.push(saving())
  const html = panel(s)
  const want = {
    day: { esHvac: 'esSaving 2.0 kWh | costLbl 0.60 AED', esIdle: 'esSaving 10.0 kWh | costLbl 3.00 AED', esImb: 'esSaving 1.0 kWh | costLbl 0.30 AED', esPf: 'esSaving 1.0 kWh | costLbl 0.30 AED' },
    week: { esHvac: 'esSaving 5.0 kWh | costLbl 1.50 AED', esIdle: 'esSaving 15.0 kWh | costLbl 4.50 AED', esImb: 'esSaving 1.0 kWh | costLbl 0.30 AED', esPf: 'esSaving 1.0 kWh | costLbl 0.30 AED' },
    month6: { esHvac: 'esSaving 5.0 kWh | costLbl 1.50 AED', esIdle: 'esSaving 22.0 kWh | costLbl 6.60 AED', esImb: 'esSaving 1.0 kWh | costLbl 0.30 AED', esPf: 'esSaving 1.0 kWh | costLbl 0.30 AED' },
  }
  for (const [per, cards] of Object.entries(want)) {
    const h = html({ ewPeriod: per })
    for (const [name, text] of Object.entries(cards)) assert.equal(cells(card(h, name)), text, `${per} ${name}`)
  }
  assert.match(html({ ewPeriod: 'week' }), /esTotal<\/i><span class="ewrtot tMonoS">22\.0 kWh/)
  assert.match(html({ ewPeriod: 'month6' }), /esTotalCost<\/i><span class="ewrtot tMonoS">8\.70 AED/)
})

test('Custom: every card uses the same dates; a point without a reading is a dash, not 0; a reversed range dashes everything', () => {
  const s = studio({ adnoc: true }); s.push(saving())
  const h = panel(s)({ ewPeriod: 'custom', ewFrom: '2026-10-30', ewTo: '2026-11-24' })
  assert.equal(cells(card(h, 'esIdle')), 'esSaving 12.0 kWh | costLbl 3.60 AED')
  assert.equal(cells(card(h, 'esHvac')), 'esSaving 3.0 kWh | costLbl 0.90 AED')
  assert.equal(cells(card(h, 'esPf')), 'esSaving -- kWh | costLbl -- AED')
  assert.match(h, /esTotal<\/i><span class="ewrtot tMonoS">15\.0 kWh/)
  const bad = panel(s)({ ewPeriod: 'custom', ewFrom: '2026-11-24', ewTo: '2026-10-30' })
  assert.equal(cells(card(bad, 'esIdle')), 'esSaving -- kWh | costLbl -- AED')
  assert.match(bad, /esTotal<\/i><span class="ewrtot tMonoS">--</)
})

test('display rounds the unrounded totals, and the total is not the sum of the rounded cards', () => {
  const s = studio({ adnoc: true })
  s.push(payload({ power_history: Object.assign(payload().power_history, {
    energy_saving_idle_his: { 2026: { November: { 25: one(7.05) } } }, energy_saving_hvac_his: { 2026: { November: { 25: one(0.04) } } },
    energy_saving_pf_his: { 2026: { November: { 25: one(0.04) } } }, energy_saving_imbalance_his: { 2026: { November: { 25: one(0.04) } } } }) }))
  const t = span(s, 'day')
  assert.equal(t.byPoint.energy_saving_idle.cost, 2.115)                                  // kept, not 2.1
  assert.equal(t.kwh, 7.17)
  const h = panel(s)({})
  assert.equal(cells(card(h, 'esIdle')), 'esSaving 7.1 kWh | costLbl 2.12 AED')        // 7.05 → 7.1, 2.115 → 2.12 (rounded, not truncated)
  assert.equal(cells(card(h, 'esHvac')), 'esSaving 0.0 kWh | costLbl 0.01 AED')
  assert.match(h, /esTotal<\/i><span class="ewrtot tMonoS">7\.2 kWh/)                  // 7.17, not 7.1 + 0.0 × 3
  assert.match(h, /esTotalCost<\/i><span class="ewrtot tMonoS">2\.15 AED/)             // 7.17 × 0.3 = 2.151
})

test('ADNOC, all four Saving mappings missing: still the Energy Saving panel, four cards, five periods, every figure a dash', () => {
  const waste = { energy_loss_idle: 4, energy_loss_hvac: 6, energy_loss_pf: 8, energy_loss_imbalance: 12, cost_impact_idle: 9, cost_impact_hvac: 11,
    cost_impact_pf: 13, cost_impact_imbalance: 15, total_waste_energy: 30, total_waste_cost: 48 }
  for (const [name, s] of [['ADNOC', studio({ adnoc: true })]]) {
    s.push(payload(waste))
    assert.equal(s.site.energyLanding.savingDays, null, name)
    const html = panel(s)
    for (const per of ['day', 'week', 'month1', 'month6', 'custom']) {
      const h = html({ ewPeriod: per, ewFrom: '2026-11-01', ewTo: '2026-11-20' })
      assert.equal(JSON.stringify([...h.matchAll(/data-act="ewPeriod" data-v="(\w+)"/g)].map(m => m[1])), '["day","week","month1","month6","custom"]', `${name} ${per}`)
      assert.match(h, new RegExp(`data-on="true" data-act="ewPeriod" data-v="${per}"`))
      assert.equal(JSON.stringify([...h.matchAll(/<span class="optname">(\w+)<\/span>/g)].map(m => m[1])), '["esIdle","esHvac","esPf","esImb"]', `${name} ${per}`)
      for (const c of ['esHvac', 'esIdle', 'esImb', 'esPf']) assert.equal(cells(card(h, c)), 'esSaving -- kWh | costLbl -- AED', `${name} ${per} ${c}`)
      assert.match(h, /<span class="alcardt">esT<\/span>/)
      assert.match(h, /esTotal<\/i><span class="ewrtot tMonoS">--<\/span>/); assert.match(h, /esTotalCost<\/i><span class="ewrtot tMonoS">--<\/span>/)
      // none of the Energy Waste readings is shown as a Saving or a total
      assert.doesNotMatch(h, /wasteLbl|ewrTotalWaste|ewrTotalCost|<span class="alcardt">ewrT</, `${name} ${per}`)
      assert.doesNotMatch(h, /(4\.0|6\.0|8\.0|12\.0|30\.0) kWh|(9|11|13|15|48)\.00/, `${name} ${per}`)
    }
  }
})

test('every other project keeps the Energy Waste panel as before: live Waste and Cost, Total Waste / Total Cost, sharePct bars, no period picker', () => {
  const waste = { energy_loss_idle: 4, energy_loss_hvac: 6, energy_loss_pf: 8, energy_loss_imbalance: 12, cost_impact_idle: 9, cost_impact_hvac: 11,
    cost_impact_pf: 13, cost_impact_imbalance: 15, total_waste_energy: 30, total_waste_cost: 48, current_month: 1000 }
  const s = studio(); s.push(payload(waste))
  // even with Energy Saving history mapped and stale Custom dates in the state, the panel is Energy Waste
  s.push(payload(Object.assign({}, waste, { power_history: { energy_saving_idle_his: { 2026: { November: { 25: { '00:00': 7 } } } } } })))
  for (const per of ['day', 'week', 'custom']) {
    const h = panel(s)({ ewPeriod: per, ewFrom: '2026-11-01', ewTo: '2026-11-20' })
    assert.doesNotMatch(h, /data-act="ewPeriod"|type="date"|data-keep|data-saving|esSaving|esTotal|<span class="alcardt">esT</, per)
    assert.match(h, /<span class="alcardt">ewrT<\/span>/); assert.match(h, /ewrBasis/)
    assert.equal(cells(card(h, 'Overnight / Idle Load')), 'wasteLbl 4.0 kWh | costLbl 9.00 AED', per)
    assert.match(h, /ewrTotalWaste<\/i><b class="tMonoS">30\.0</); assert.match(h, /ewrTotalCost<\/i><b class="tMonoS">48\.00</)
    const shares = [...h.matchAll(/ewrchip[^>]*>[^<]*<\/span>\s*<span class="tMonoS msA">([^<]*)</g)].map(m => m[1])
    assert.equal(JSON.stringify(shares), JSON.stringify(s.site.energyLanding.kpis.map(k => Number.isFinite(k.sharePct) ? k.sharePct.toFixed(2) + '%' : '--')), per)
  }
})

test('the panel renders without the Saving helper or the history at all (the selector, cards and totals stay)', () => {
  const s = studio({ adnoc: true }); s.push(payload({ energy_loss_idle: 4 }))
  delete s.window.EKO_SAVING
  const h = panel(s)({ ewPeriod: 'custom', ewFrom: '2026-11-24', ewTo: '2026-10-30' })
  assert.match(h, /class="row segbox ewseg"/); assert.match(h, /type="date"[^>]*data-f="to"/)
  assert.equal(cells(card(h, 'esIdle')), 'esSaving -- kWh | costLbl -- AED')
  assert.match(h, /esTotal<\/i><span class="ewrtot tMonoS">--</)
})

test('the bars: each category\'s Saving / Total Energy Saving × 100 for the picked period, never the Waste readings', () => {
  const bars = h => [...h.matchAll(/<span class="ewrchip"[^>]*>([^<]+)<\/span>\s*<span class="tMonoS msA">([^<]+)</g)].map(m => m[1] + ' ' + m[2]).join(' | ')
  const widths = h => [...h.matchAll(/<span class="ewrbar"[^>]*>(?:<span[^>]*width:([\d.]+)%)?/g)].map(m => m[1] ? +m[1] : 0)
  const s = studio({ adnoc: true }); s.push(saving({ energy_loss_idle: 5, current_month: 1000 }))   // the old formula would give 0.50%
  const html = panel(s)
  assert.equal(bars(html({})), 'Overnight / Idle Load 71.43% | HVAC / EPR 14.29% | Power Factor 7.14% | Load Imbalance 7.14%')   // 10, 2, 1, 1 of 14
  assert.equal(bars(html({ ewPeriod: 'week' })), 'Overnight / Idle Load 68.18% | HVAC / EPR 22.73% | Power Factor 4.55% | Load Imbalance 4.55%')   // 15, 5, 1, 1 of 22
  const w = widths(html({}))
  assert.ok(Math.abs(w.reduce((a, x) => a + x, 0) - 100) < 1e-9, String(w))                        // unrounded widths: exactly 100 together
  assert.equal(w[0], 10 / 14 * 100)
  assert.match(html({}), /esBasis/); assert.doesNotMatch(html({}), /ewrBasis/)
  // a category with no Saving in the range: a dash and no bar; the rest share the total
  const c = html({ ewPeriod: 'custom', ewFrom: '2026-10-30', ewTo: '2026-11-24' })                 // idle 12, HVAC 3 of 15
  assert.equal(bars(c), 'Overnight / Idle Load 80.00% | HVAC / EPR 20.00% | Power Factor -- | Load Imbalance --')
  // no Saving history (only Waste readings), or a total of 0: every bar a dash and empty, no division by zero
  const none = studio({ adnoc: true }); none.push(payload({ energy_loss_idle: 5, energy_loss_hvac: 3, current_month: 1000 }))
  assert.equal(bars(panel(none)({})), 'Overnight / Idle Load -- | HVAC / EPR -- | Power Factor -- | Load Imbalance --')
  assert.deepEqual(widths(panel(none)({})), [0, 0, 0, 0])
  const zero = studio({ adnoc: true }); zero.push(payload({ power_history: Object.assign(payload().power_history, {
    energy_saving_idle_his: { 2026: { November: { 25: one(0) } } }, energy_saving_hvac_his: { 2026: { November: { 25: one(0) } } } }) }))
  assert.equal(bars(panel(zero)({})), 'Overnight / Idle Load -- | HVAC / EPR -- | Power Factor -- | Load Imbalance --')
  assert.doesNotMatch(panel(zero)({}), /NaN|Infinity/)
})

test('Arabic: the same panel, labels from the language file', () => {
  const s = studio({ adnoc: true }); s.push(saving())
  const h = panel(s, 'ar')({ ewPeriod: 'week' })
  assert.equal(cells(card(h, 'esIdle')), 'esSaving 15.0 kWh | costLbl 4.50 AED')
  const en = fs.readFileSync(new URL('../static/dashboard/js/i18n/en.js', import.meta.url), 'utf8')
  const ar = fs.readFileSync(new URL('../static/dashboard/js/i18n/ar.js', import.meta.url), 'utf8')
  for (const k of ['ewPer.week', 'ewPer.custom', 'esT', 'esSaving', 'esHvac', 'esIdle', 'esImb', 'esPf', 'esTotal', 'esTotalCost', 'costLbl'])
    for (const [name, src] of [['en', en], ['ar', ar]]) assert.equal(src.split(`"${k}":`).length - 1, 1, `${k} once in ${name}`)
})

test('Settings: Energy Saving is its own history group of four, apart from the live Energy Waste points', async () => {
  const { build } = await import('esbuild')
  const src = new URL('../src', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
  const out = await build({ stdin: { contents: "export * from './lib/finMappingCatalog'; export { toBackendSettings } from './lib/finSettings'", resolveDir: src, loader: 'ts' },
    alias: { '@': src }, bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent' })
  const mod = { exports: {} }; vm.runInNewContext(out.outputFiles[0].text, { module: mod, exports: mod.exports, Date, URL })
  const c = mod.exports, J = JSON.stringify   // vm values: compare as JSON
  assert.ok(c.HISTORY_GROUPS.includes('Energy Saving'))
  const saving = c.catalogFor('history').filter(e => e.group === 'Energy Saving').map(e => e.key)
  assert.equal(J(saving), J(['energy_saving_hvac_his', 'energy_saving_idle_his', 'energy_saving_imbalance_his', 'energy_saving_pf_his']))
  // the Energy Waste option, unchanged and still selectable: every key, label and the block it maps in
  assert.equal(J(c.catalogFor('live').filter(e => e.group === 'Energy Waste & Risk').map(e => [e.key, e.label, e.block, e.used])), J([
    ['energy_loss_idle', 'Idle waste', 'live', true], ['cost_impact_idle', 'Idle cost', 'live', true],
    ['energy_loss_hvac', 'HVAC waste', 'live', true], ['cost_impact_hvac', 'HVAC cost', 'live', true],
    ['energy_loss_pf', 'Power factor waste', 'live', true], ['cost_impact_pf', 'Power factor cost', 'live', true],
    ['energy_loss_imbalance', 'Load imbalance waste', 'live', true], ['cost_impact_imbalance', 'Load imbalance cost', 'live', true],
    ['total_waste_energy', 'Total waste energy', 'live', true], ['total_waste_cost', 'Total waste cost', 'live', true],
    ['waste_risk_month_energy', 'Monthly energy for risk bars', 'live', true]]))
  assert.ok(c.LIVE_GROUPS.includes('Energy Waste & Risk'))
  // a project's saved Energy Waste mapping goes to the backend exactly as saved
  assert.equal(J(c.toBackendSettings({ dashboardSampleData: 'adnoc', finLivePoints: WASTE_LIVE }).finLivePoints), J(WASTE_LIVE))
  // the point suggestions never offer an Energy Waste point or a month-to-date SAVING_*_KPI point for Energy Saving
  const P = (ref, navName) => ({ ref: 'p:{project}:r:' + ref, navName, unit: 'kWh', kind: 'Number', his: true })
  const views = c.pointViews([P('kpi-idle', 'SAVING_IDLE_LOAD_KPI'), P('kpi-hvac', 'SAVING_HVAC_EPR_KPI'), P('kpi-pf', 'SAVING_PF_KPI'), P('kpi-imb', 'SAVING_LOAD_IMB_KPI'),
    P('loss-idle', 'ENERGY_LOSS_IDLE'), P('loss-hvac', 'ENERGY_LOSS_HVAC'), P('loss-pf', 'ENERGY_LOSS_PF'), P('loss-imb', 'ENERGY_LOSS_LOAD_IMB'),
    P('es-idle', 'ENERGY_SAVING_IDLE'), P('es-hvac', 'ENERGY_SAVING_HVAC'), P('es-pf', 'ENERGY_SAVING_PF'), P('es-imb', 'ENERGY_SAVING_LOAD_IMB')])
  for (const [key, want] of [['energy_saving_idle_his', 'es-idle'], ['energy_saving_hvac_his', 'es-hvac'], ['energy_saving_pf_his', 'es-pf'], ['energy_saving_imbalance_his', 'es-imb']])
    assert.equal(J(c.rankPoints(c.catalogEntry('history', key), views).map(v => v.ref)), J(['p:{project}:r:' + want]), key)
  // unmapped stays unmapped: no fallback to the Energy Waste point, for ADNOC or any other project
  const live = { energy_loss_idle: 'p:{project}:r:waste-1' }
  assert.equal(c.toBackendSettings({ dashboardSampleData: 'adnoc', finLivePoints: live }).finEndpoints?.energy_saving_idle_his, undefined)
  assert.equal(c.toBackendSettings({ finLivePoints: live }).finEndpoints?.energy_saving_idle_his, undefined)
})

/* Reports: Energy Cost from the Saving history over the REPORT's window; Power Factor from the power_factor mapping */
const load = (s, f) => vm.runInContext(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), vm.createContext(Object.assign(s.window, { window: s.window, TextEncoder })), { filename: f })
const quiet = fn => { const info = console.info; console.info = () => {}; try { return fn() } finally { console.info = info } }

/* The client's Cost points: each category's existing live "… cost" mapping (cost_impact_*), read through its FIN history as Saving
   is. Values are deliberately NOT Saving × 0.3, so a Saving-derived cost cannot pass. Load imbalance has no Cost history. */
const COST = {
  cost_impact_idle_his: { 2026: { October: { 30: one(2.5) }, November: { 24: one(1.75), 25: one(4) } } },
  cost_impact_hvac_his: { 2026: { November: { 24: Object.assign(one(1), one(1.25, '23:00')), 25: one(0.5) } } },   // the day's last reading, 1.25
  cost_impact_pf_his: { 2026: { November: { 25: one(0.25) } } },
}
const costed = (extra = {}) => { const p = saving(extra); Object.assign(p.power_history, COST); return p }

test('ADNOC report Energy Cost = the Cost points over the report window, whatever period the dashboard shows; never Saving × a rate', () => {
  const s = studio({ adnoc: true }); s.push(costed({ power_factor: 0.93 }))
  quiet(() => {
    const f = s.figs()                                                   // Morning report, today: 4 + 0.5 + 0.25
    assert.deepEqual([f['derived.energyCostTodayAed'].value, f['derived.energyCostTodayAed'].unit, f['derived.energyCostTodayAed'].labelKey], [4.75, 'AED', 'rpF.energyCostToday'])
    assert.equal(s.figs('morning-report', { kind: 'month' })['derived.energyCostTodayAed'].value, 7.75)
    assert.equal(s.figs('morning-report', { kind: 'month' })['derived.energyCostTodayAed'].labelKey, 'rpF.energyCostMtd')
    assert.equal(s.figs('morning-report', { kind: 'prevMonth' })['derived.energyCostTodayAed'].value, 2.5)   // October: idle only
    assert.equal(s.figs('morning-report', { kind: 'week' })['derived.energyCostTodayAed'].value, 7.75)       // Mon 23 → Wed 25
    const days3 = s.figs('morning-report', { kind: 'days', n: 3 })['derived.energyCostTodayAed']               // Mon 23 → Wed 25, not "today"
    assert.deepEqual([days3.value, days3.labelKey], [7.75, 'rpF.energyCostPeriod'])
    assert.equal(s.figs('morning-report', { kind: 'today' })['derived.energyCostTodayAed'].labelKey, 'rpF.energyCostToday')
    assert.equal(s.figs('executive-monthly')['derived.energyCostMtdAed'].value, 7.75)
    assert.equal(s.figs('executive-monthly')['derived.energyCostPrevMonthAed'].value, 2.5)
  })
})

const savingTable = doc => doc.sections.find(x => x.id === 'saving').widgets.find(w => w.labelKey === 'rpW.saving')

test('Scenario A: ADNOC Energy performance and Executive show Energy Saving (not Waste) with the Cost points, per category and in total', () => {
  const s = studio({ adnoc: true }); s.push(costed({ energy_loss_idle: 70, energy_loss_hvac: 30, cost_impact_idle: 99 }))
  quiet(() => {
    const f = s.figs('energy-performance')                               // today
    assert.equal(f.doc.sections.map(x => x.id).join(), 'period,hero,load,saving,anom,bench')
    assert.ok(!f.doc.sections.some(x => x.id === 'waste'))
    assert.deepEqual([f['derived.savingKwh'].value, f['derived.savingKwh'].labelKey, f['derived.savingCostAed'].value, f['derived.savingCostAed'].labelKey], [14, 'esTotal', 4.75, 'ewrTotalCost'])
    assert.ok(!('derived.wasteAedMtd' in f) && !('derived.avoidableAedMo' in f))
    assert.deepEqual(JSON.parse(JSON.stringify(savingTable(f.doc).rows)),
      [['rpCat.hvac', 2, 0.5], ['rpCat.idle', 10, 4], ['rpCat.imbalance', 1, null], ['rpCat.pf', 1, 0.25], ['rpRow.total', 14, 4.75]])
    const m = s.figs('energy-performance', { kind: 'month' })            // the date filter moves both
    assert.deepEqual([m['derived.savingKwh'].value, m['derived.savingCostAed'].value], [22, 7.75])
    assert.deepEqual(JSON.parse(JSON.stringify(savingTable(m.doc).rows)).map(r => r[2]), [1.75, 5.75, null, 0.25, 7.75])
    const x = s.figs('executive-monthly')                                // month by default
    assert.ok(x.doc.sections.some(z => z.id === 'saving') && !x.doc.sections.some(z => z.id === 'waste'))
    assert.deepEqual([x['derived.savingKwh'].value, x['derived.savingCostAed'].value], [22, 7.75])
  })
})

test('Scenario B: Saving history present, Cost history missing for the window: Saving shows, every Cost is a dash, PDF and XLSX still build', () => {
  const s = studio({ adnoc: true }); s.push(saving())                  // no Cost history at all
  load(s, 'static/dashboard/js/reports/export.js')
  quiet(() => {
    const f = s.figs('energy-performance')
    assert.deepEqual([f['derived.savingKwh'].value, f['derived.savingCostAed'].value, f['derived.savingCostAed'].fmt], [14, null, '—'])
    assert.deepEqual(JSON.parse(JSON.stringify(savingTable(f.doc).rows)).map(r => r[2]), [null, null, null, null, null])
    assert.equal(s.figs()['derived.energyCostTodayAed'].value, null)    // not 14 × 0.3
    const html = s.html(f.doc)
    assert.match(html, /<td>rpRow\.total<\/td><td class="tMonoS">14\.0<\/td><td>—<\/td>/)
    assert.ok(s.window.EKO_RX.workbookSheets({ data: s.site, lang: 'en', state: {}, t: k => k }, f.doc).length > 1)
  })
  const c = studio({ adnoc: true }); c.push(costed())                  // Cost history exists, but not for that window
  quiet(() => {
    const p = c.figs('energy-performance', { kind: 'days', n: 1 })
    assert.equal(p['derived.savingKwh'].value, 14)
    const prev = c.figs('executive-monthly')['derived.energyCostPrevMonthAed'].value
    assert.equal(prev, 2.5)
    const october = COST.cost_impact_idle_his[2026].October
    delete COST.cost_impact_idle_his[2026].October
    try {
      const d = studio({ adnoc: true }); d.push(costed())
      assert.equal(d.figs('morning-report', { kind: 'prevMonth' })['derived.energyCostTodayAed'].value, null)   // October Saving is 7 kWh; no October Cost → dash
    } finally {
      COST.cost_impact_idle_his[2026].October = october   // shared fixture: restored even when an assertion fails
    }
  })
})

test('Scenario C: no Saving history: Saving is a dash; the Waste readings and Waste history are never used', () => {
  const s = studio({ adnoc: true })
  s.push(payload({ energy_loss_idle: 70, energy_loss_hvac: 30, energy_loss_pf: 11, energy_loss_imbalance: 22, total_waste_energy: 133,
    power_history: Object.assign(payload().power_history, { energy_loss_idle_his: { 2026: { November: { 25: one(70) } } } }) }))
  quiet(() => {
    const f = s.figs('energy-performance')
    assert.deepEqual([f['derived.savingKwh'].value, f['derived.savingCostAed'].value], [null, null])
    assert.deepEqual(JSON.parse(JSON.stringify(savingTable(f.doc).rows)), [['rpCat.hvac', null, null], ['rpCat.idle', null, null], ['rpCat.imbalance', null, null], ['rpCat.pf', null, null], ['rpRow.total', null, null]])
    assert.doesNotMatch(s.html(f.doc), />(70|30|11|22|133)(\.0)?</)
  })
})

test('Scenario D: every other project keeps the Waste section, waste × tariff and kWh × tariff cost; the Cost history is not asked for', async () => {
  const s = studio(); s.push(costed({ energy_loss_idle: 7 }))
  const f = s.figs('energy-performance'), x = s.figs('executive-monthly')
  assert.ok(f.doc.sections.some(z => z.id === 'waste') && !f.doc.sections.some(z => z.id === 'saving'))
  assert.ok(x.doc.sections.some(z => z.id === 'waste') && !x.doc.sections.some(z => z.id === 'saving'))
  assert.ok('derived.wasteAedMtd' in f && !('derived.savingKwh' in f))
  assert.equal(s.figs()['derived.energyCostTodayAed'].value, 36)       // 120 kWh × 0.3 tariff, as before
  const c = await ts(), live = { cost_impact_idle: 'p:{project}:r:c-1', cost_impact_hvac: 'p:{project}:r:c-2', cost_impact_pf: 'p:{project}:r:c-3', cost_impact_imbalance: 'p:{project}:r:c-4' }
  const adnoc = c.toBackendSettings({ dashboardSampleData: 'adnoc', finLivePoints: live }).finEndpoints
  assert.deepEqual(Object.keys(adnoc).filter(k => k.startsWith('cost_impact_')).sort(), ['cost_impact_hvac_his', 'cost_impact_idle_his', 'cost_impact_imbalance_his', 'cost_impact_pf_his'])
  assert.match(adnoc.cost_impact_hvac_his, /hisRead\(@p:\{project\}:r:c-2,/)
  assert.equal(c.toBackendSettings({ dashboardSampleData: 'adnoc', finLivePoints: live, finEndpoints: { cost_impact_idle_his: hisOf('own-1') } }).finEndpoints.cost_impact_idle_his, hisOf('own-1'))
  for (const other of [{ finLivePoints: live }, { dashboardSampleData: 'medical', finLivePoints: live }])
    assert.ok(!Object.keys(c.toBackendSettings(other).finEndpoints || {}).some(k => k.startsWith('cost_impact_')))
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

test('Scenario E: PDF and XLSX print the same prepared figures and the Energy Saving section, with no Waste labels', () => {
  const s = studio({ adnoc: true }); s.push(costed({ power_factor: 0.93 }))
  load(s, 'static/dashboard/js/reports/export.js')
  quiet(() => {
    const doc = s.figs().doc, html = s.html(doc)
    assert.match(html, /rpF\.energyCostToday<\/span>\s*<span class="rpfval"><b class="tMono">4\.7<\/b>/)   // 4.75, the report's truncation to 1 place
    assert.match(html, /kPfNow<\/span>\s*<span class="rpfval"><b class="tMono">0\.93<\/b>/)
    const figs = s.window.EKO_RX.workbookSheets({ data: s.site, lang: 'en', state: {}, t: k => k }, doc)[0].rows
    assert.ok(figs.some(r => r[0] === 'rpF.energyCostToday' && r[1] === 4.75), JSON.stringify(figs))
    assert.ok(figs.some(r => r[0] === 'kPfNow' && r[1] === 0.93))
    // Energy performance (the client's screenshot): the Saving section in the preview/PDF HTML and in the XLSX, same values
    const ep = s.figs('energy-performance', { kind: 'month' }).doc, eh = s.html(ep)
    assert.doesNotMatch(eh, /rpS\.waste|rpW\.waste|rpF\.wasteMtd|rpF\.avoidableMo|rpCol\.driver/)
    assert.match(eh, /<h3 class="rph3">esSaving/)
    assert.match(eh, /esTotal<\/span>\s*<span class="rpfval"><b class="tMono">22\.0<\/b>/)
    assert.match(eh, /ewrTotalCost<\/span>\s*<span class="rpfval"><b class="tMono">7\.7<\/b>/)
    assert.match(eh, /<td>rpCat\.idle<\/td><td class="tMonoS">15\.0<\/td><td class="tMonoS">5\.7<\/td>/)
    assert.match(eh, /<td>rpCat\.imbalance<\/td><td class="tMonoS">1\.0<\/td><td>—<\/td>/)
    const sheets = s.window.EKO_RX.workbookSheets({ data: s.site, lang: 'en', state: {}, t: k => k }, ep)
    const sv = sheets.find(x => x.rows[0][0] === 'esSaving · rpW.saving')
    assert.ok(sv, sheets.map(x => x.rows[0][0]).join(' / '))
    assert.deepEqual(JSON.parse(JSON.stringify(sv.rows.slice(1, 7))), [['rpCol.category', 'kWh', 'AED'], ['rpCat.hvac', 5, 1.75], ['rpCat.idle', 15, 5.75],
      ['rpCat.imbalance', 1, null], ['rpCat.pf', 1, 0.25], ['rpRow.total', 22, 7.75]])
    assert.ok(sheets[0].rows.some(r => r[0] === 'ewrTotalCost' && r[1] === 7.75))
  })
})
