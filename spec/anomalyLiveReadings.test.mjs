import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const meter = 'WARSAN PMU_BK'
const historyKey = 'PMU_BK_his'
// Test inputs: a cumulative meter with hourly consumption of 20, then 34.7 kWh.
const history = { 2026: { November: { 23: { 7: 1000, 8: 1020, 9: 1054.7 } } } }
const emptyLive = { total_energy: null, active_power: null, current: null, voltage: null, frequency: null }

// The charts' real scale helper, so the stubbed EKO_C below never drifts from widgets.js.
const widgets = { window: {} }
vm.runInContext(read('static/dashboard/js/components/widgets.js'), vm.createContext(widgets))
const { chartScale } = widgets.window.EKO_C

function dashboard({ board = false, configured = true } = {}) {
  const listeners = new Map()
  class TestDate extends Date {
    constructor(...args) { super(...(args.length ? args : ['2026-11-23T10:00:00Z'])) }
  }
  const window = {
    DASHBOARD_OVERLAY: true,
    INJECTED_PROJECT_CONFIG: {
      site: { name: 'WARSAN', finProject: 'adnocWarsan', timezone: 'UTC' },
      meters: configured ? [{ name: meter, equip: meter, his: historyKey }] : undefined,
      powerBoards: board ? [{ name: 'BK', liveKey: 'bk_live', historyKey, meter }] : undefined,
    },
    addEventListener(type, fn) { listeners.set(type, fn) },
    removeEventListener() {},
    EKO_C: {
      esc: v => String(v ?? ''),
      fmt: (v, digits = 1) => Number(v).toFixed(digits),
      ctl: () => '',
      chartScale,
    },
  }
  const context = vm.createContext({ window, Date: TestDate, Intl, console })
  for (const path of ['static/dashboard/js/data/site.marsa.js', 'static/js/data-map.js', 'static/dashboard/js/components/analytics.js']) {
    vm.runInContext(read(path), context, { filename: path })
  }
  const site = window.EKO_DATA.marsa
  return {
    site,
    push(type, data) { listeners.get('dashboard-data')({ detail: { type, data } }) },
    render() {
      return window.EKO_A.anomPage({ data: site, lang: 'en', state: {}, t: (key, args) => args ? key + JSON.stringify(args) : key })
    },
  }
}

test('history populates evidence and time-of-day while live tiles and measurements stay unavailable', () => {
  const d = dashboard()
  d.push('power', { power_history: { [historyKey]: history } })
  d.push('meters', { [meter]: emptyLive })
  assert.equal(d.site.power.pmus[0].kwh, null)
  assert.equal(d.site.power.pmuFlats[meter].length, 2)
  const html = d.render()
  assert.match(html, /class="ovknum">--</)
  assert.match(html, /<th scope="row">WARSAN PMU_<wbr>BK<\/th>\s*(<td>--<\/td>\s*){5}/)
  assert.match(html, /<polyline points=/, 'evidence uses the historical readings')
  assert.match(html, /class="todvals">[\s\S]*?>34\.7<\/span>/, 'time-of-day uses hourly consumption')
  assert.match(html, /anomPmuFoot\{&?"mw":"--"\}/, 'unavailable energy is not totaled as zero')
})

test('live meter values appear, then clear when FIN reports null despite available history', () => {
  const d = dashboard()
  d.push('power', { power_history: { [historyKey]: history } })
  d.push('meters', { [meter]: { total_energy: 148376.96875, current: 12, voltage: 230, frequency: 50, active_power: 3 } })
  assert.equal(d.site.power.pmus[0].kwh, 148376.96875)
  assert.match(d.render(), /class="ovknum">148377\.0</)
  d.push('meters', { [meter]: emptyLive })
  d.push('power', { power_history: { [historyKey]: history } })
  assert.equal(d.site.power.pmus[0].kwh, null, 'a history refresh cannot refill the live value')
  assert.match(d.render(), /class="ovknum">--</)
})

test('linked board history never supplies a live measurement or retains an old board reading', () => {
  const d = dashboard({ board: true })
  const push = value => d.push('power', { bk_live: value, power_history: { [historyKey]: history } })
  push(null)
  d.push('meters', { [meter]: emptyLive })
  assert.equal(d.site.power.pmus[0].kwh, null)
  push(1250.75)
  assert.equal(d.site.power.pmus[0].kwh, 1250.75)
  push(null)
  assert.equal(d.site.power.pmus[0].kwh, null)
  assert.ok(d.site.power.pmuFlats[meter].length, 'history remains available')
  d.push('meters', { [meter]: { ...emptyLive, total_energy: 1500 } })
  assert.equal(d.site.power.pmus[0].kwh, 1500, 'a reporting live meter remains usable when the board live key is null')
  d.push('meters', {})
  assert.equal(d.site.power.pmus[0].kwh, null, 'a missing meter clears its previous live reading')
})

test('automatically listed board meters also reject historical values, and live zero is valid', () => {
  const d = dashboard({ board: true, configured: false })
  d.push('power', { bk_live: null, power_history: { [historyKey]: history } })
  d.push('meters', {})
  assert.equal(d.site.power.pmus[0].kwh, null)
  d.push('meters', { [meter]: { ...emptyLive, total_energy: 0 } })
  assert.equal(d.site.power.pmus[0].kwh, 0)
  assert.match(d.render(), /class="ovknum">0\.0</)
  d.push('meters', null)
  assert.equal(d.site.power.pmus[0].kwh, null)
})
