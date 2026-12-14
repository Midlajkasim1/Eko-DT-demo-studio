import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

// Data Centre on FIN data (live.js), and Data Mapping's own keys placed on dashboard pages (Extra readings).
const point = (navName, currentValue, unit = '', bool = null) => ({ navName, currentValue, unit, bool, reporting: true })
const unit = (id, ...points) => ({ id, finId: 'x', st: 'ok', points: points.map(p => ({ ...p, id: `p:dc:r:${id}.${p.navName}` })) })
const link = (type, name, ...fields) => ({ type, name, equip: name, points: Object.fromEntries(fields.map(f => [f, `p:{project}:r:${name}.${f}`])) })
function load(mode, { demo, links = [], figures = [], power } = {}) {
  const own = () => 'OWN', ids = ['dcSummary', 'dcPanel', 'dcPower', 'dcCdu', 'dcCfdPg']
  const WIDGETS = Object.fromEntries(ids.map(id => [id, demo ? () => '<div class="pwarea">DEMO</div>' : own]))
  const site = { alarms: [], assets: demo ? [{ id: 'CH-DC-GF-01' }] : [], dataCentre: demo }
  const window = {
    EKO_I18N: { en: {}, ar: {} }, EKO_P: { WIDGETS }, INJECTED_PROJECT_CONFIG: { dashboard: { mode }, dcEquipment: links, dcFigures: figures }, EKO_DATA: { marsa: site }, DashboardData: { power },
    EKO_C: { summaryShell: (E, t, inner) => inner, modShell: (E, t, a, b, inner) => inner },
    EKO_DC_UI: { esc: v => String(v), num: v => String(v), hhmm: () => '10:00', active: () => [], worstFirst: () => 0, raisedMs: () => 0,
      t: (E, key, vars = {}) => E.t(key).replace(/\{(\w+)\}/g, (m, k) => vars[k]) },
  }
  vm.runInContext(fs.readFileSync(new URL('../static/dashboard/modules/datacentre/live.js', import.meta.url), 'utf8'), vm.createContext({ window }))
  const E = { data: site, state: {}, lang: 'en', t: k => window.EKO_I18N.en[k] || k, navName: () => 'Page' }
  return { window, W: WIDGETS, E, site }
}

test('Live: a page shows the FIN equipment that is its own, "--" where FIN has no reading, and keeps its own "Not configured" with none', () => {
  const links = [link('ups', 'UPS_A_01', 'OutputPower', 'UPSMode'), link('ups', 'UPS_B_01', 'AlarmStatus')]
  const { W, E, site } = load('live', { links })
  assert.equal(W.dcPower(E), 'OWN')
  site.assets = [unit('UPS_C_01', point('OutputPower', '9kW', 'kW'))]
  assert.match(W.dcPower(E), />--</, 'a point is read only where Data Mapping chose it')
  assert.doesNotMatch(W.dcPower(E), /UPS_C_01/)
  site.assets = [unit('UPS_A_01', point('OutputPower', '600.7kW', 'kW'), point('UPSMode', 'Normal')), unit('UPS_B_01', point('AlarmStatus', 'Off', '', false))]
  const html = W.dcPower(E)
  assert.match(html, /UPS_A_01/)
  assert.match(html, /600\.7 <small>kW/)
  assert.match(html, />--</)
  assert.equal(W.dcCdu(E), 'OWN')
  assert.equal(W.dcCfdPg(E), 'OWN')
})

test('a unit is in alarm by its own alarm point, and says so', () => {
  const { window: { EKO_DC_LIVE: L } } = load('live')
  const state = (...p) => L.stateOf(L.build([unit('CHILLER_01', ...p)], [link('chiller', 'CHILLER_01', ...p.map(x => x.navName))].map(m => (p.length ? m : { ...m, points: {} }))).list[0] || { asset: {}, pts: new Map() })[0]
  assert.equal(state(point('RunStatus', 'On', '', true), point('AlarmStatus', 'On', '', true)), 'alarm')
  assert.equal(state(point('RunStatus', 'Off', '', false)), 'stop')
  assert.equal(state(), 'noData')
})

test('a figure with its own point in Data Mapping reads it, with no equipment needed; with no value it reads "--"', () => {
  const power = { dc_mdb_power: 1234, units: { dc_mdb_power: 'kW' } }
  const { W, E } = load('live', { figures: ['dc_mdb_power', 'dc_ups_output'], power })
  const html = W.dcPower(E)
  assert.match(html, /data-fig="kMdb"><span>[^<]*<\/span><b>1234 <small>kW/)
  assert.match(html, /data-fig="kUps"><span>[^<]*<\/span><b>--</)
  assert.equal(W.dcCdu(E), 'OWN')
})

const ctx = { console: {}, window: {} }
vm.runInNewContext(fs.readFileSync(new URL('../static/dashboard/modules/datacentre/demo-data.js', import.meta.url), 'utf8'), ctx)

test('Live + Demo: FIN readings replace the demo ones, the demo equipment stays, and a page can show either', () => {
  const dc = ctx.window.EKO_DC_DEMO.site
  const links = [link('chiller', 'CHILLER_01', 'RunStatus', 'ChillerLoad'), link('ups', 'UPS_A_01', 'OutputPower')]
  const { W, E, site } = load('hybrid', { demo: dc, links })
  assert.match(W.dcPower(E), /DEMO/)
  site.assets = [unit('CHILLER_01', point('RunStatus', 'On', '', true), point('ChillerLoad', '77%', '%')), unit('UPS_A_01', point('OutputPower', '600.7kW', 'kW'))]
  assert.equal(site.assets.map(a => a.id).join(), 'CHILLER_01,UPS_A_01,CH-DC-GF-01')
  assert.equal(dc.schematic.chillers['CH-DC-GF-01'].loadPct, 77)
  assert.equal(dc.power.nodes.find(n => n.id === 'UPS-1A').kw, 601)
  assert.equal(dc.power.nodes.find(n => n.id === 'UPS-2A').kw, 672, 'no FIN reading: the demo value')
  assert.match(W.dcPower(E), /UPS_A_01/)
  E.state.dcLvDemo = '1'
  assert.match(W.dcPower(E), /dcLvSw.*DEMO/s)
})

const root = fileURLToPath(new URL('..', import.meta.url))
const bundle = await build({ stdin: { contents: "export * from './lib/dashboard/setup'", resolveDir: root + 'src', loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', tsconfig: root + 'tsconfig.app.json' })
const M = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))

test('Extra readings: only keys added in Data Mapping, on a page that is shown', () => {
  const settings = extras => ({ finLivePoints: { hall_temp: 'p:{project}:r:1-2', current_month: 'p:{project}:r:1-3', board_x: 'p:{project}:r:1-4' },
    dashboard: { version: 1, template: 'datacentre', mode: 'live', extras } })
  assert.deepEqual(M.extraReadingKeys(settings()), ['hall_temp'])
  const at = extras => M.resolveDashboardSetup(settings(extras)).extras
  assert.deepEqual(at({ hall_temp: { page: 'datacentre.power' } }), [{ key: 'hall_temp', page: 'datacentre.power', name: 'Hall temp' }])
  assert.deepEqual(at({ hall_temp: { page: 'energy' } }), [], 'Energy is off in this template')
  assert.deepEqual(at({ gone: { page: 'datacentre' } }), [])
  assert.deepEqual(at(), [])
})
