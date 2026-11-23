import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

function dashboard() {
  let onData
  class TestDate extends Date {
    constructor(...args) { super(...(args.length ? args : ['2026-11-23T10:00:00Z'])) }
    static now() { return new Date('2026-11-23T10:00:00Z').getTime() }
  }
  const window = {
    DASHBOARD_OVERLAY: true,
    INJECTED_PROJECT_CONFIG: { site: { name: 'WARSAN', finProject: 'adnocWarsan', timezone: 'UTC' } },
    addEventListener(type, fn) { if (type === 'dashboard-data') onData = fn },
    EKO_A: { chrome: () => '' }, EKO_LAYOUTS: {},
  }
  const context = vm.createContext({ window, Intl, Date: TestDate, console })
  for (const file of ['static/dashboard/js/data/site.marsa.js', 'static/dashboard/js/components/widgets.js', 'static/js/data-map.js']) {
    vm.runInContext(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'), context, { filename: file })
  }
  const site = window.EKO_DATA.marsa
  const render = range => window.EKO_C.powerPage({ data: site, lang: 'en', state: { pageId: 'power', pwTrendRange: range }, t: (key, vars) => key + (vars ? JSON.stringify(vars) : '') })
  return {
    site,
    push(data) { onData({ detail: { type: 'power', data } }) },
    card(range = 'today') { return render(range).match(/<span class="ovklbl">pwPeak<\/span>[\s\S]*?<span class="ovknum">([^<]*)<\/span>/)?.[1] },
    page: render,
    trend(range = 'today') { return render(range).split('pwPeakTrend')[1].split('</article>')[0] },
  }
}
const history = hours => ({ 2026: { November: { 23: hours } } })

test('the Power peak card shows the mapped FIN status and clears it when unavailable', () => {
  const d = dashboard()
  d.push({ peak_demand: 75, kpi_peak_demand: 'Excellent', power_history: {} })
  assert.match(d.page('today'), /data-tone="pos">Excellent</)
  d.push({ peak_demand: 75, kpi_peak_demand: null, power_history: {} })
  assert.equal(d.card(), '75.0')
  assert.doesNotMatch(d.page('today'), />Excellent</)
})

test('daily live peak of 75 kW appears in the card without creating historical graph values', () => {
  const d = dashboard()
  d.push({ peak_demand: 75, power_history: {} })
  assert.equal(d.card(), '75.0')
  assert.equal(d.site.metrics.peakTodayKw, 75)
  assert.equal(d.site.metrics.peakTodayMw, 0.075)
  assert.equal(d.site.power.peakAvgKw, null)
  for (const range of ['hourly', 'today', 'weekly', 'monthly']) {
    assert.equal(d.card(range), '75.0')
    assert.doesNotMatch(d.trend(range), /pkavg39|<polyline|<circle/, `${range} graph has no invented readings or average`)
  }
})

test('the graph uses history independently of changes or loss of the live peak', () => {
  const d = dashboard()
  const power_history = { Peak_Demand_his: history({ 8: 40, 9: 60 }) }
  d.push({ peak_demand: 75, power_history })
  assert.equal(d.card(), '75.0')
  assert.equal(d.site.power.peakSeries[8], 40)
  assert.equal(d.site.power.peakSeries[9], 60)
  assert.equal(d.site.power.peakAvgKw, 50)
  assert.match(d.trend(), /<polyline/)
  assert.match(d.trend(), /pkavg39/)
  d.push({ peak_demand: 90, power_history })
  assert.equal(d.card(), '90.0')
  assert.equal(d.site.power.peakSeries[9], 60)
  d.push({ peak_demand: null, power_history })
  assert.equal(d.card(), '--', 'history cannot supply the live card')
  assert.match(d.trend(), /<polyline/, 'history remains available when live readings stop')
  d.push({ peak_demand: 0, power_history: {} })
  assert.equal(d.card(), '0.0', 'a reporting zero is a valid live peak')
  assert.equal(d.site.power.peakAvgKw, null)
  assert.doesNotMatch(d.trend(), /pkavg39/, 'an empty history refresh clears the old average')
})

test('missing hours stay gaps and isolated historical readings remain visible', () => {
  const d = dashboard()
  d.push({ peak_demand: 75, power_history: { Peak_Demand_his: history({ 8: 0, 10: 60 }) } })
  assert.equal(d.site.power.peakSeries[8], 0)
  assert.equal(d.site.power.peakSeries[9], null)
  assert.equal(d.site.power.peakSeries[10], 60)
  assert.equal(d.site.power.peakAvgKw, 30, 'gaps do not count as zero in the average')
  assert.equal((d.trend().match(/<circle/g) || []).length, 2)
  assert.doesNotMatch(d.trend(), /<polyline/, 'the line does not bridge an unreported hour')
  assert.equal((d.trend('hourly').match(/<circle/g) || []).length, 1)
})

test('live MW values keep precision and historical MW values are normalized to the graph kW unit', () => {
  const d = dashboard()
  d.push({ peak_demand: 0.075, units: { peak_demand: 'MW', Peak_Demand_his: 'MW' },
    power_history: { Peak_Demand_his: history({ 8: 0.04, 9: 0.06 }) } })
  assert.equal(d.card(), '0.075')
  assert.equal(d.site.metrics.peakTodayKw, 75)
  assert.equal(d.site.power.peakSeries[8], 40)
  assert.equal(d.site.power.peakSeries[9], 60)
  assert.equal(d.site.power.peakAvgKw, 50)
})
