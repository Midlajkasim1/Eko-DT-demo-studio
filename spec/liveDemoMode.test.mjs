import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

// Dashboard Setup "Live + Demo" (mode 'hybrid'): static/js/data-map.js applies FIN over the demo values.
function dashboard(mode) {
  let onData
  const window = {
    document: {},
    DASHBOARD_OVERLAY: true,
    INJECTED_PROJECT_CONFIG: { site: { name: 'Medical', finProject: 'med' }, sampleData: 'medical', dashboard: { mode, template: 'medical' } },
    addEventListener(type, fn) { if (type === 'dashboard-data') onData = fn },
    EKO: { set() {} },
  }
  const context = vm.createContext({ window, Intl, console })
  const run = file => vm.runInContext(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'), context, { filename: file })
  run('static/dashboard/js/data/site.marsa.js')
  const site = window.EKO_DATA.marsa
  // demo figures, as the simulator leaves them
  Object.assign(site.metrics, { iaq: 63, loadNowKw: 693, peakTodayKw: 800 })
  Object.assign(site.energyLanding, { performancePct: 96, mtdKwh: 89000, currentKw: 693, overnightDeviationPct: 3, overnightWordEn: 'Healthy' })
  site.liveEnergyLanding = structuredClone(site.energyLanding)
  site.energyLanding.sumGauges = [{ labelEn: 'LOAD FACTOR', val: 71, wordEn: 'Steady', tone: 'ok' }]
  site.energyLanding.kpis = [{ key: 'chiller', gaugeVal: 12, stateEn: 'Below its curve', tone: 'warn', wasteKwh: 40 }]
  run('static/js/data-map.js')
  return {
    site,
    el: () => site.energyLanding,
    keys: () => site.energyLanding.kpis.map(k => k.key).join(),
    push(data) { onData({ detail: { type: 'power', data } }) },
  }
}

const mapped = { iaq_index: null, after_hours_deviation: null, load_factor: null, chiller_efficiency_loss: null, energy_deviation: null }

test('a mapped point with no reading keeps the demo value; a reading replaces it; losing it brings the demo back', () => {
  const d = dashboard('hybrid')
  d.push(mapped)
  assert.equal(d.site.metrics.iaq, 63)
  assert.equal(d.el().overnightDeviationPct, 3)
  assert.equal(d.el().overnightWordEn, 'Healthy')
  assert.equal(d.el().sumGauges[0].val, 71)
  assert.equal(d.el().kpis[0].gaugeVal, 12)

  d.push({ ...mapped, iaq_index: 88, after_hours_deviation: 7, load_factor: 55, chiller_efficiency_loss: 9 })
  assert.equal(d.site.metrics.iaq, 88)
  assert.equal(d.el().overnightDeviationPct, 7)
  assert.equal(d.el().sumGauges[0].val, 55)
  assert.equal(d.el().kpis[0].gaugeVal, 9)

  d.push(mapped)
  assert.equal(d.site.metrics.iaq, 63)
  assert.equal(d.el().overnightDeviationPct, 3)
  assert.equal(d.el().sumGauges[0].val, 71)
  assert.equal(d.el().kpis[0].gaugeVal, 12)
})

test('a live number with no status point drops the demo words about it, and they return with the demo number', () => {
  const d = dashboard('hybrid')
  d.push({ ...mapped, after_hours_deviation: 7, load_factor: 55, chiller_efficiency_loss: 9 })
  assert.equal(d.el().overnightWordEn, null)
  assert.equal(d.el().sumGauges[0].wordEn, null)
  assert.equal(d.el().kpis[0].stateEn, null)
  d.push(mapped)
  assert.equal(d.el().overnightWordEn, 'Healthy')
  assert.equal(d.el().sumGauges[0].wordEn, 'Steady')
  assert.equal(d.el().kpis[0].stateEn, 'Below its curve')
})

test('nothing mapped leaves every demo figure', () => {
  const d = dashboard('hybrid')
  d.push({})
  assert.equal(d.el().performancePct, 96)
  assert.equal(d.el().perfState, undefined)
  assert.equal(d.el().mtdKwh, 89000)
  assert.equal(d.el().currentKw, 693)
  assert.equal(d.site.metrics.peakTodayKw, 800)
})

test('a live-only Energy card joins only while FIN sends its reading', () => {
  const d = dashboard('hybrid')
  d.push(mapped)
  assert.equal(d.keys(), 'chiller')
  assert.equal(d.el().sumGauges.length, 1)

  d.push({ ...mapped, after_hours_deviation: 7, energy_deviation: 2 })
  assert.equal(d.keys(), 'chiller,overnight')
  assert.equal(d.el().kpis[1].gaugeVal, 7)
  assert.equal(d.el().sumGauges[1].val, 2)

  d.push(mapped)
  assert.equal(d.keys(), 'chiller')
  assert.equal(d.el().sumGauges.length, 1)
})

test('each card knows whether its figure is FIN\'s, demo, or part of each', () => {
  const d = dashboard('hybrid')
  d.push(mapped)
  assert.equal(d.site.liveCards['overview.iaq'], undefined)
  assert.equal(d.site.liveCards['waste.chiller'], undefined)
  d.push({ ...mapped, iaq_index: 88, chiller_efficiency_loss: 9 })
  assert.equal(d.site.liveCards['overview.iaq'], 'live')
  assert.equal(d.site.liveCards['waste.chiller'], 'mixed')
  d.push(mapped)
  assert.equal(d.site.liveCards['overview.iaq'], undefined)
})

test('Live mode still clears a reading FIN does not have', () => {
  const d = dashboard('live')
  d.push(mapped)
  assert.equal(d.el().overnightDeviationPct, null)
  assert.equal(d.el().sumGauges[0].val, null)
  assert.equal(d.keys(), 'chiller')
})
