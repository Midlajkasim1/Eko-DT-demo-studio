import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

function dashboard({ sampleData = false } = {}) {
  let onData, paints = 0
  const window = {
    document: {},
    DASHBOARD_OVERLAY: true,
    INJECTED_PROJECT_CONFIG: { site: { name: 'WARSAN', finProject: 'adnocWarsan' }, sampleData },
    addEventListener(type, fn) { if (type === 'dashboard-data') onData = fn },
    EKO: { set() { paints++ } },
  }
  const context = vm.createContext({ window, Intl, console })
  for (const file of ['static/dashboard/js/data/site.marsa.js', 'static/dashboard/js/energy-performance.js', 'static/dashboard/js/components/widgets.js', 'static/dashboard/js/components/analytics.js', 'static/js/data-map.js']) {
    vm.runInContext(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'), context, { filename: file })
  }
  const site = window.EKO_DATA.marsa
  return {
    site,
    card: key => site.energyLanding.kpis.find(k => k.key === key),
    electricalCard: label => site.systems.groups.find(g => g.id === 'electrical').cards.find(c => c.labelEn === label),
    hvacCard: label => site.systems.groups.find(g => g.id === 'hvac').cards.find(c => c.labelEn === label),
    push(data) { onData({ detail: { type: 'power', data } }) },
    paints: () => paints,
    render() { return window.EKO_C.energyModPanel({ data: site, lang: 'en', state: {}, t: key => key }) },
    renderElectrical() { return window.EKO_A.systemsSummary({ data: site, lang: 'en', state: { sub: 'electrical' }, t: key => key, alarmInGroup: () => false }) },
    renderHvac() { return window.EKO_A.systemsSummary({ data: site, lang: 'en', state: { sub: 'hvac' }, t: key => key, alarmInGroup: () => false }) },
    renderSummary() { return window.EKO_C.energySummary({ data: site, lang: 'en', state: {}, t: key => key }) },
  }
}

test('HVAC Energy Performance displays the mapped 100 percent and shares Energy Summary status', () => {
  const d = dashboard()
  for (const value of [100, 85, 75, 0, 125]) {
    d.push({ energy_performance: value, units: { energy_performance: '%' } })
    const card = d.hvacCard('ENERGY PERFORMANCE')
    assert.equal(card.v, value)
    assert.equal(card.u, '%')
    assert.equal(card.v, d.site.energyLanding.performancePct)
    assert.equal(card.capEn, d.site.energyLanding.perfWordEn)
    assert.equal(card.capAr, d.site.energyLanding.perfWordAr)
    assert.equal(card.tone, d.site.energyLanding.perfStatus.tone)
  }
  d.push({ energy_performance: 100 })
  assert.match(d.renderHvac(), /ENERGY PERFORMANCE[\s\S]*?>100\.0<span class="ovkunit">%<\/span>/)
})

test('HVAC Energy Performance clears missing or invalid readings instead of keeping old percentages', () => {
  const d = dashboard()
  for (const data of [{ energy_performance: null }, {}, { energy_performance: 501 }, { energy_performance: 'invalid' }]) {
    d.push({ energy_performance: 100 })
    d.push(data)
    const card = d.hvacCard('ENERGY PERFORMANCE')
    assert.equal(card.v, null)
    assert.equal(card.capEn, null)
    assert.equal(card.capAr, null)
    assert.equal(card.tone, 'ok')
  }
})

test('HVAC Energy Performance keeps a signed negative reading instead of clearing it', () => {
  const d = dashboard()
  d.push({ energy_performance: 100 })
  d.push({ energy_performance: -1, units: { energy_performance: '%' } })
  const card = d.hvacCard('ENERGY PERFORMANCE')
  assert.equal(card.v, -1)
  assert.equal(card.v, d.site.energyLanding.performancePct)
  assert.equal(card.capEn, d.site.energyLanding.perfWordEn)
  assert.equal(card.tone, d.site.energyLanding.perfStatus.tone)
  assert.match(d.renderHvac(), /ENERGY PERFORMANCE[\s\S]*?>-1\.0<span class="ovkunit">%<\/span>/)
})

test('FIN Energy Performance status overrides derived bands in HVAC and Energy Summary and clears on null', () => {
  const d = dashboard()
  d.push({ energy_performance: 100, kpi_energy_performance: 'Excellent' })
  assert.equal(d.site.energyLanding.perfWordEn, 'Excellent')
  assert.equal(d.site.energyLanding.perfStatus.dot, 'ok')
  assert.equal(d.hvacCard('ENERGY PERFORMANCE').capEn, 'Excellent')
  assert.match(d.renderHvac(), />Excellent</)
  assert.match(d.renderSummary(), />Excellent</)
  assert.doesNotMatch(d.renderSummary(), /Unhealthy/)
  d.push({ energy_performance: 100, kpi_energy_performance: 'Unhealthy' })
  assert.equal(d.hvacCard('ENERGY PERFORMANCE').tone, 'warn')
  d.push({ energy_performance: 100, kpi_energy_performance: null })
  assert.equal(d.hvacCard('ENERGY PERFORMANCE').v, 100)
  assert.equal(d.hvacCard('ENERGY PERFORMANCE').capEn, null)
  assert.equal(d.site.energyLanding.perfStatus, null, 'unavailable mapped status cannot fall back to derived bands')
  d.push({ energy_performance: null, kpi_energy_performance: 'Excellent' })
  assert.equal(d.site.energyLanding.perfStatus, null)
})

test('temperature, comfort, energy deviation and peak cards use their mapped FIN statuses', () => {
  const d = dashboard()
  const values = { temp_deviation: 10, comfort_compliance: 90, energy_deviation: 100, peak_demand: 75 }
  const statuses = { kpi_temp_deviation: 'Excellent', kpi_comfort_compliance: 'Acceptable', kpi_energy_deviation: 'Normal', kpi_peak_demand: 'Warning' }
  d.push({ ...values, ...statuses })
  assert.equal(d.hvacCard('TEMPERATURE DEVIATION INDEX').capEn, 'Excellent')
  assert.equal(d.hvacCard('COMFORT ENERGY INDEX').capEn, 'Acceptable')
  assert.equal(d.electricalCard('ENERGY DEVIATION').capEn, 'Normal')
  assert.equal(d.site.energyLanding.sumGauges.find(g => g.key === 'enDev').wordEn, 'Normal')
  assert.equal(d.electricalCard('PEAK DEMAND').capEn, 'Warning')
  assert.equal(d.electricalCard('PEAK DEMAND').tone, 'warn')
  assert.equal(d.site.power.peakStatus.en, 'Warning')
  d.push({ ...values, ...Object.fromEntries(Object.keys(statuses).map(key => [key, null])) })
  for (const label of ['TEMPERATURE DEVIATION INDEX', 'COMFORT ENERGY INDEX']) assert.equal(d.hvacCard(label).capEn, null)
  for (const label of ['ENERGY DEVIATION', 'PEAK DEMAND']) assert.equal(d.electricalCard(label).capEn, null)
  assert.equal(d.electricalCard('PEAK DEMAND').tone, 'ok')
  assert.equal(d.site.power.peakStatus, null)
  assert.equal(d.site.energyLanding.sumGauges.find(g => g.key === 'enDev').wordEn, null)
})

test('Overnight Summary and its optimization card clear an unavailable FIN status together', () => {
  const d = dashboard()
  d.push({ after_hours_deviation: 10, kpi_after_hours_ratio: 'Warning' })
  assert.equal(d.site.energyLanding.overnightWordEn, 'Warning')
  assert.equal(d.card('overnight').stateEn, 'Warning')
  d.push({ after_hours_deviation: 10, kpi_after_hours_ratio: null })
  assert.equal(d.site.energyLanding.overnightWordEn, null)
  assert.equal(d.card('overnight').stateEn, null)
})

test('Electrical cards follow the same live mappings as Energy and Peak Demand has no fixed caption', () => {
  const d = dashboard()
  d.push({ load_factor: 72.5, kpi_load_factor: 'Steady', load_imbalance: 7.5, kpi_load_imbalance: 'Warning', peak_demand: 75 })
  assert.equal(d.electricalCard('LOAD FACTOR').v, 72.5)
  assert.equal(d.electricalCard('LOAD FACTOR').capEn, 'Steady')
  assert.equal(d.electricalCard('LOAD IMBALANCE INDEX').v, 7.5)
  assert.equal(d.electricalCard('LOAD IMBALANCE INDEX').capEn, 'Warning')
  assert.equal(d.electricalCard('LOAD IMBALANCE INDEX').tone, 'warn')
  assert.equal(d.electricalCard('PEAK DEMAND').v, 75)
  assert.equal(d.electricalCard('PEAK DEMAND').capEn, null)
  assert.equal(d.electricalCard('PEAK DEMAND').capAr, null)
  const html = d.renderElectrical()
  assert.match(html, /LOAD FACTOR[\s\S]*?>72\.5</)
  assert.match(html, /LOAD IMBALANCE INDEX[\s\S]*?>7\.5</)
  assert.match(html, /PEAK DEMAND[\s\S]*?>75\.0</)
  assert.doesNotMatch(html, /Recorded|مسجل/)
  d.push({ load_factor: 0, load_imbalance: 0, peak_demand: 0 })
  for (const label of ['LOAD FACTOR', 'LOAD IMBALANCE INDEX', 'PEAK DEMAND']) assert.equal(d.electricalCard(label).v, 0)
  d.push({ load_factor: null, load_imbalance: null, peak_demand: null })
  for (const label of ['LOAD FACTOR', 'LOAD IMBALANCE INDEX', 'PEAK DEMAND']) {
    assert.equal(d.electricalCard(label).v, null)
    assert.equal(d.electricalCard(label).capEn, null)
  }
})

test('Electrical Peak Demand converts live MW to kW without using history', () => {
  const d = dashboard()
  d.push({ peak_demand: 0.075, units: { peak_demand: 'MW' } })
  assert.equal(d.electricalCard('PEAK DEMAND').v, 75)
  assert.equal(d.electricalCard('PEAK DEMAND').u, 'kW')
  d.push({ power_history: {} })
  assert.equal(d.electricalCard('PEAK DEMAND').v, null)
})

test('load factor gauge follows its own live percentage and FIN status, then clears missing readings', () => {
  const d = dashboard()
  const gauge = () => d.site.energyLanding.sumGauges.find(g => g.key === 'loadFactor')
  d.push({ load_factor: 72.5, kpi_load_factor: 'Steady' })
  assert.equal(gauge().val, 72.5)
  assert.equal(gauge().wordEn, 'Steady')
  assert.equal(gauge().tone, 'ok')
  d.push({ load_factor: 41.2, kpi_load_factor: 'Warning' })
  assert.equal(gauge().val, 41.2)
  assert.equal(gauge().wordEn, 'Warning')
  assert.equal(gauge().tone, 'warn')
  d.push({ load_factor: 0, kpi_load_factor: null })
  assert.equal(gauge().val, 0)
  assert.equal(gauge().wordEn, null, 'the value alone does not invent a status')
  d.push({ load_factor: null })
  assert.equal(gauge().val, null)
  assert.equal(gauge().tone, 'ok')
  d.push({ load_factor: 55, kpi_load_factor: 'Fair' })
  d.push({})
  assert.equal(gauge().val, null, 'an unmapped value also clears')
  assert.equal(gauge().wordEn, null)
})

test('sample load factor is preserved until the project maps it', () => {
  const d = dashboard({ sampleData: true })
  const gauge = d.site.energyLanding.sumGauges.find(g => g.key === 'loadFactor')
  Object.assign(gauge, { val: 70, wordEn: 'Steady', wordAr: 'Steady', tone: 'ok' })
  d.push({})
  assert.equal(gauge.val, 70)
  assert.equal(gauge.wordEn, 'Steady')
  d.push({ load_factor: null, kpi_load_factor: null })
  assert.equal(gauge.val, null)
  assert.equal(gauge.wordEn, null)
})

test('power factor and imbalance use their own live value, status, waste and cost on each refresh', () => {
  const d = dashboard()
  d.push({ current_month: 1000,
    power_factor: 0.97, kpi_power_factor: 'Healthy', energy_loss_pf: 10, cost_impact_pf: 4,
    load_imbalance: 7.5, kpi_load_imbalance: 'Warning', energy_loss_imbalance: 20, cost_impact_imbalance: 9 })
  assert.equal(d.card('pf').gaugeVal, 0.97)
  assert.equal(d.card('pf').stateEn, 'Healthy')
  assert.equal(d.card('pf').tone, 'ok')
  assert.equal(d.card('pf').wasteKwh, 10)
  assert.equal(d.card('pf').costAed, 4)
  assert.equal(d.card('pf').sharePct, 1)
  assert.equal(d.card('imbalance').gaugeVal, 7.5)
  assert.equal(d.card('imbalance').stateEn, 'Warning')
  assert.equal(d.card('imbalance').tone, 'warn')
  assert.equal(d.card('imbalance').costAed, 9)
  assert.equal(d.site.energyLanding.wasteTotalKwh, 30)
  assert.equal(d.site.energyLanding.wasteTotalAed, null, 'the total cost comes only from total_waste_cost, never a sum')
  assert.match(d.render(), /ewrTotalCost<\/i><b class="tMonoS">13\.00</, 'without that point the widget sums the card costs 4 + 9')
  assert.match(d.render(), /class="optval tMonoS msA">0\.97</, 'power factor keeps two decimal places')

  d.push({ current_month: 1000,
    power_factor: 0.82, kpi_power_factor: 'Poor', energy_loss_pf: 30, cost_impact_pf: 12,
    load_imbalance: 1.2, kpi_load_imbalance: 'Normal', energy_loss_imbalance: 0, cost_impact_imbalance: 0 })
  assert.equal(d.card('pf').gaugeVal, 0.82)
  assert.equal(d.card('pf').stateEn, 'Poor')
  assert.equal(d.card('pf').tone, 'warn')
  assert.equal(d.card('pf').costAed, 12)
  assert.equal(d.card('pf').sharePct, 3)
  assert.equal(d.card('imbalance').gaugeVal, 1.2)
  assert.equal(d.card('imbalance').tone, 'ok')
  assert.equal(d.card('imbalance').sharePct, 0)
  assert.match(d.render(), /\(Poor\)/)

  d.push({ current_month: 1000, total_waste_cost: 20,
    power_factor: 0.82, kpi_power_factor: 'Poor', energy_loss_pf: 30, cost_impact_pf: 12,
    load_imbalance: 1.2, kpi_load_imbalance: 'Normal', energy_loss_imbalance: 0, cost_impact_imbalance: 0 })
  assert.equal(d.site.energyLanding.wasteTotalAed, 20)
  assert.match(d.render(), /ewrTotalCost<\/i><b class="tMonoS">20\.00</, 'the mapped total_waste_cost wins over the card sum (12)')
})

test('missing or null live readings clear all four cards, totals and risk bars and repaint', () => {
  const d = dashboard()
  d.push({ current_month: 1000,
    after_hours_deviation: 10, kpi_after_hours_ratio: 'Warning', energy_loss_idle: 7, cost_impact_idle: 3,
    hvac_epr: 1.2, kpi_hvac_epr: 'Poor', energy_loss_hvac: 8, cost_impact_hvac: 4,
    power_factor: 0.9, kpi_power_factor: 'Poor', energy_loss_pf: 9, cost_impact_pf: 5,
    load_imbalance: 8, kpi_load_imbalance: 'Warning', energy_loss_imbalance: 10, cost_impact_imbalance: 6 })
  const paints = d.paints()
  d.push({ power_factor: null, kpi_power_factor: null, energy_loss_pf: null, cost_impact_pf: null })
  for (const key of ['overnight', 'epr', 'pf', 'imbalance']) {
    for (const field of ['gaugeVal', 'stateEn', 'stateAr', 'wasteKwh', 'costAed', 'sharePct']) {
      assert.equal(d.card(key)[field], null, `${key}.${field} clears`)
    }
    assert.equal(d.card(key).tone, 'ok')
  }
  assert.equal(d.site.energyLanding.wasteTotalKwh, null)
  assert.equal(d.site.energyLanding.wasteTotalAed, null)
  assert.ok(d.paints() > paints)
  const html = d.render()
  assert.match(html, /class="optval tMonoS msA">--</)
  assert.doesNotMatch(html, /\(Poor\)|\(Warning\)/)
})

test('numeric values do not invent KPI status, energy waste or cost', () => {
  const d = dashboard()
  d.push({ power_factor: 0.82, load_imbalance: 10 })
  for (const key of ['pf', 'imbalance']) {
    assert.equal(d.card(key).stateEn, null)
    assert.equal(d.card(key).wasteKwh, null)
    assert.equal(d.card(key).costAed, null)
  }
})

test('sample mode preserves unmapped fields but clears an explicitly mapped null reading', () => {
  const d = dashboard({ sampleData: true })
  Object.assign(d.card('pf'), { gaugeVal: 0.98, stateEn: 'Healthy', wasteKwh: 12, costAed: 6, sharePct: 2 })
  d.push({})
  assert.equal(d.card('pf').gaugeVal, 0.98)
  assert.equal(d.card('pf').wasteKwh, 12)
  assert.equal(d.card('pf').sharePct, 2)
  d.push({ power_factor: null, kpi_power_factor: null, energy_loss_pf: null, cost_impact_pf: null })
  assert.equal(d.card('pf').gaugeVal, null)
  assert.equal(d.card('pf').stateEn, null)
  assert.equal(d.card('pf').wasteKwh, null)
  assert.equal(d.card('pf').costAed, null)
})
