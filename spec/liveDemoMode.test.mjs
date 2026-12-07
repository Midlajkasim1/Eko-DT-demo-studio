import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

// Dashboard Setup "Live + Demo" (mode 'hybrid'). The client's rule: a point FIN has shows FIN's reading, and nothing
// where that reading is empty; only a figure with no FIN point shows the demo value.
function dashboard(mode, { livePoints, host } = {}) {
  let onData
  const window = {
    document: {},
    DASHBOARD_OVERLAY: true,
    INJECTED_PROJECT_CONFIG: { site: { name: 'Medical', finProject: 'ekoHospital' }, sampleData: 'medical', dashboard: { mode, template: 'medical' }, fin: { livePoints } },
    addEventListener(type, fn) { if (type === 'dashboard-data') onData = fn },
    EKO: { set() {} },
    EKO_HOST_ENGINE: host,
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
  Object.assign(context, { EKO_DATA: window.EKO_DATA, EKO: window.EKO })   // a browser's window is its global; data-map reads both
  run('static/js/data-map.js')
  return {
    site,
    el: () => site.energyLanding,
    keys: () => site.energyLanding.kpis.map(k => k.key).join(),
    push(data) { onData({ detail: { type: 'power', data } }) },
    equipment(list) { onData({ detail: { type: 'equipment', data: { timestamp: 1, equipment: list } } }) },
  }
}

const mapped = { iaq_index: null, after_hours_deviation: null, load_factor: null, chiller_efficiency_loss: null }

test('a point FIN has shows its reading or stays empty, never the demo value; an unmapped figure keeps the demo value', () => {
  const d = dashboard('hybrid')
  d.push(mapped)
  assert.equal(d.site.metrics.iaq, null)
  assert.equal(d.el().overnightDeviationPct, null)
  assert.equal(d.el().sumGauges[0].val, null)
  assert.equal(d.el().kpis[0].gaugeVal, null)
  assert.equal(d.el().kpis[0].wasteKwh, 40, 'its energy point is not mapped')
  assert.equal(d.el().performancePct, 96)
  assert.equal(d.site.metrics.peakTodayKw, 800)

  d.push({ iaq_index: 88, after_hours_deviation: 7, load_factor: 55, chiller_efficiency_loss: 9 })
  assert.equal(d.site.metrics.iaq, 88)
  assert.equal(d.el().overnightDeviationPct, 7)
  assert.equal(d.el().sumGauges[0].val, 55)
  assert.equal(d.el().kpis[0].gaugeVal, 9)

  d.push(mapped)
  assert.equal(d.site.metrics.iaq, null, 'a reading that stops leaves no old value behind')
  assert.equal(d.el().kpis[0].gaugeVal, null)

  d.push({})
  assert.equal(d.site.metrics.iaq, 63, 'unmapped again: demo')
  assert.equal(d.el().kpis[0].gaugeVal, 12)
})

test('a point Data Mapping names counts even when a poll leaves it out', () => {
  const d = dashboard('hybrid', { livePoints: { iaq_index: '@p:x', hourly_energy: '@p:y' } })
  d.push({})
  assert.equal(d.site.metrics.iaq, null)
  assert.equal(d.site.metrics.loadNowKw, null)
  assert.equal(d.el().currentKw, null)
  assert.equal(d.site.metrics.peakTodayKw, 800)
})

test('a FIN number with no status point drops the demo words about it, and they return once unmapped', () => {
  const d = dashboard('hybrid')
  d.push({ ...mapped, after_hours_deviation: 7, load_factor: 55, chiller_efficiency_loss: 9 })
  assert.equal(d.el().overnightWordEn, null)
  assert.equal(d.el().sumGauges[0].wordEn, null)
  assert.equal(d.el().kpis[0].stateEn, null)
  d.push({})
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

test('a live-only Energy card joins only while its point is mapped', () => {
  const d = dashboard('hybrid')
  d.push({})
  assert.equal(d.keys(), 'chiller')
  d.push({ after_hours_deviation: null, energy_deviation: 2 })
  assert.equal(d.keys(), 'chiller,overnight')
  assert.equal(d.el().kpis[1].gaugeVal, null)
  assert.equal(d.el().sumGauges[1].val, 2)
  d.push({})
  assert.equal(d.keys(), 'chiller')
  assert.equal(d.el().sumGauges.length, 1)
})

test('each card knows whether its figure is FIN\'s, demo, or part of each', () => {
  const d = dashboard('hybrid')
  d.push({})
  assert.equal(d.site.liveCards['overview.iaq'], undefined)
  assert.equal(d.site.liveCards['waste.chiller'], undefined)
  d.push({ iaq_index: null, chiller_efficiency_loss: 9 })
  assert.equal(d.site.liveCards['overview.iaq'], 'live', 'an empty FIN point is not demo')
  assert.equal(d.site.liveCards['waste.chiller'], 'mixed')
})

test('Live mode still clears a reading FIN does not have', () => {
  const d = dashboard('live')
  d.push(mapped)
  assert.equal(d.el().overnightDeviationPct, null)
  assert.equal(d.el().sumGauges[0].val, null)
  assert.equal(d.keys(), 'chiller')
})

// Heat Map: rooms linked to Hospital units. Point names and kinds as the saved EKO Hospital export has them.
const point = (navName, currentValue, kind = 'Number') => ({ navName, currentValue, kind, id: 'p:' + navName, reporting: true })
const equipment = [
  { name: 'AHU_01', type: 'ahu', floor: 'LEVEL-01', points: [point('FD&D_5_CO2_Level_High', 'Off', 'Bool'), point('RA CO2', '455ppm'), point('RA Temp', '22.05°C'), point('SA Temp', '16°C')] },
  { name: 'FCU_03', type: 'fcu', floor: 'LEVEL-02', points: [point('Zone_Temperature_Sensor_Fault', 'Normal', 'Str'), point('ZoneTemp', '23.97°C'), point('ZoneHumidity', '63%RH')] },
  { name: 'VAV_07', type: 'vav', floor: 'LEVEL-02', points: [point('ZoneTemp', null)] },
]
const room = (n, name) => ({ guid: 'room-' + n, name, element: 'Room ' + n, level: 'LEVEL-01' })

test('a room reads its own unit, then the air handling unit serving it; no point means demo, an empty point stays empty', () => {
  const d = dashboard('hybrid', { host: {
    spaceLinks: () => [room(1, 'FCU_03'), room(2, 'VAV_07'), room(3, 'Ward 3')],
    servedLinks: () => [{ equip: 'AHU_01', rooms: ['room-2', 'room-3'] }],
  } })
  d.equipment(equipment)
  const zone = name => d.site.heat.zones.find(z => z.nameEn === name)
  assert.equal(zone('FCU_03').liveTemp, 23.97, 'not the sensor fault point')
  assert.equal(zone('FCU_03').liveRh, 63)
  assert.match(zone('FCU_03').co2Id, /^sample:/, 'no CO2 point anywhere: demo')
  const served = zone('VAV_07 · AHU_01')
  assert.equal(served.liveTemp, null, 'the VAV has the point; it is empty')
  assert.equal(served.liveCo2, 455, 'from the AHU, not its high level flag')
  const ahu = zone('AHU_01')
  assert.equal(ahu.liveTemp, 22.05, 'return air, not supply air')
  assert.equal(ahu.liveCo2, 455)
  assert.equal(d.site.heat.rooms.length, 3)
})

test('Live + Demo adds water, gas and ESG demo figures that agree with each other', () => {
  const window = {}
  const context = vm.createContext({ window, console })
  vm.runInContext(fs.readFileSync(new URL('../static/dashboard/js/sim/medical-apply.js', import.meta.url), 'utf8'), context)
  const d = { metrics: {}, summary: [{ key: 'water', notConfigured: true }], esg: { history: { months: [{ o: -1 }, { o: 0 }] },
    boundary: { floorAreaM2: 9400 }, notConfigured: ['water', 'ctWater', 'waste', 'refrigerant', 'fuel', 'bills'], packs: [{ kpis: {}, targets: {} }], ieq: { zones: [{ periods: { '7d': {} } }] } } }
  window.EKO_SIM.utilities(d, new Date(2026, 11, 9, 14, 30).getTime())
  const sum = a => Math.round(a.reduce((s, v) => s + v, 0) * 10) / 10
  assert.equal(d.water.todayM3, sum(d.water.todayH))
  assert.equal(d.metrics.waterTodayM3, d.water.todayM3)
  assert.equal(d.summary[0].notConfigured, false)
  assert.ok(d.gas.mtdM3 > d.gas.todayM3)
  assert.deepEqual(Array.from(d.esg.notConfigured), ['ctWater', 'refrigerant', 'fuel'])
  assert.ok(d.esg.history.months.every(m => m.waterM3 > 0))
  assert.ok(d.esg.packs[0].kpis.waterIntensity.v > 0)
  assert.ok(d.esg.ieq.zones[0].periods['7d'].pm25 > 0)
})
