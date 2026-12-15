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
function load(mode, { demo, links = [], figures = [], power, ids = ['dcSummary', 'dcPanel', 'dcPower', 'dcCdu', 'dcCfdPg', 'dcGens', 'dcKpi'] } = {}) {
  const own = () => 'OWN'
  const WIDGETS = Object.fromEntries(ids.map(id => [id, demo ? () => '<div class="pwarea">DEMO</div>' : own]))
  const site = { alarms: [], assets: demo ? [{ id: 'CH-DC-GF-01' }] : [], dataCentre: demo }
  const window = {
    EKO_I18N: { en: {}, ar: {} }, EKO_P: { WIDGETS }, INJECTED_PROJECT_CONFIG: { dashboard: { mode }, dcEquipment: links, dcFigures: figures }, EKO_DATA: { marsa: site }, DashboardData: { power },
    EKO_C: { summaryShell: (E, t, inner) => inner, modShell: (E, t, a, b, inner) => inner, kpiAttrs: id => ` data-dashboard-kpi="${id}"` },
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
  assert.match(html, /data-fig="kMdb"[^>]*><span[^>]*>[^<]*<\/span><b>1234 <small>kW/)
  assert.match(html, /data-fig="kUps"[^>]*><span[^>]*>[^<]*<\/span><b>--</)
  assert.equal(W.dcCdu(E), 'OWN')
})

test('Thermal, Energy and water and Generators cards: FIN point when mapped, else the equipment, else "--"', () => {
  const figure = (html, id) => html.match(new RegExp(`data-fig="${id}"[^>]*><span[^>]*>[^<]*</span><b>(.*?)</b>`))?.[1]
  const power = { dc_pue: 1.42, units: {} }
  const { W, E, site } = load('live', { links: [link('gen', 'GEN_01', 'FuelLevel', 'ActivePower')], figures: ['dc_pue'], power })
  site.assets = [unit('GEN_01', point('FuelLevel', '64%', '%'), point('ActivePower', '900kW', 'kW'))]
  assert.equal(figure(W.dcGens(E), 'kGenF'), '64 <small>%</small>')
  assert.equal(figure(W.dcGens(E), 'kGenP'), '900 <small>kW</small>')
  assert.equal(figure(W.dcKpi(E), 'kPue'), '1.42')
  assert.equal(figure(W.dcKpi(E), 'kWue'), '--')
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
const bundle = await build({ stdin: { contents: "export * from './lib/dashboard/setup'; export { mappingKeys } from './lib/finMappingCatalog'; export { kpiDataSource } from './lib/dashboard/kpiDataSources'; export { DASHBOARD_KPIS, DASHBOARD_WIDGETS, templateContent } from './lib/dashboard/catalog'", resolveDir: root + 'src', loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', tsconfig: root + 'tsconfig.app.json' })
const M = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))

/* every KPI card the Data Centre template lists: its pages' and its Overview's */
const dcCards = () => ['overview', 'datacentre', 'alarm-center'].flatMap(module => M.templateContent(M.DASHBOARD_KPIS, module, 'datacentre')).flatMap(group => group.cards)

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

test('Data Mapping on a Data Centre dashboard lists only the readings a page that is on shows', () => {
  const settings = (subpages, modules) => ({ dashboard: { version: 1, template: 'datacentre', mode: 'live', subpages, modules } })
  const keys = (s, block = 'live', value) => M.mappingKeys(block, value, undefined, M.mappingPages(s))
  const live = keys(settings())
  for (const key of ['dc_mdb_power', 'load_factor', 'peak_demand']) assert.ok(live.includes(key), key)
  for (const key of ['total_water', 'water_tank_fill', 'total_gas', 'current_month', 'daily_energy', 'temp_deviation']) assert.ok(!live.includes(key), key)
  assert.ok(!keys(settings(), 'history').some(key => /Water|Gas/.test(key)))
  assert.ok(keys(settings(), 'live', { total_water: 'p:{project}:r:1-2' }).includes('total_water'), 'a saved mapping is never hidden')
  assert.ok(keys(settings({}, { utilities: true })).includes('total_water'), 'the Utilities page on')
  assert.equal(M.mappingPages({ dashboard: { version: 1, template: 'medical', mode: 'live' } }), null, 'other templates list every reading')
})

test('every reading a Systems card reads is listed while its page is on', () => {
  const cards = M.DASHBOARD_KPIS.flatMap(group => group.cards).filter(card => /^systems\.(hvac|electrical)\./.test(card.id))
  assert.ok(cards.length >= 7)
  for (const card of cards) {
    const page = card.id.split('.').slice(0, 2).join('.')
    const listed = M.mappingKeys('live', undefined, undefined, new Set(['systems', page]))
    for (const key of M.kpiDataSource(card.id, 'systems', false).live ?? []) assert.ok(listed.includes(key), `${card.id}: ${key}`)
  }
})

test('Dashboard Setup: every Data Centre figure is a KPI card with its own Map inputs, and its tables are widgets', () => {
  const settings = { dashboard: { version: 1, template: 'datacentre', mode: 'live', kpis: { 'dc.power.mdb': false, 'dc.w.ups': false } } }
  const cards = dcCards()
  assert.equal(new Set(cards.map(card => card.id)).size, cards.length, 'each switch has its own id')
  const mapping = M.mappingKeys('live', undefined, undefined, M.mappingPages(settings)).filter(key => key.startsWith('dc_'))
  assert.deepEqual([...new Set(cards.flatMap(card => M.kpiDataSource(card.id, 'datacentre', false).live ?? []))].sort(), mapping.sort())
  assert.match(M.kpiDataSource('dc.health.stale', 'datacentre', false).summary, /no FIN point to choose/)
  assert.ok(M.DASHBOARD_WIDGETS.some(group => group.module === 'datacentre' && group.widgets.some(widget => widget.id === 'dc.w.chiller')))
  assert.deepEqual(M.resolveDashboardSetup(settings).hiddenKpis.filter(id => id.startsWith('dc.')).sort(), ['dc.power.mdb', 'dc.w.ups'])
})

test('Dashboard Setup: the Data Centre Overview lists its own cards in place of the standard ones, and no other template does', () => {
  const ids = (list, template, key) => M.templateContent(list, 'overview', template).flatMap(group => group[key]).map(item => item.id)
  for (const [list, key] of [[M.DASHBOARD_KPIS, 'cards'], [M.DASHBOARD_WIDGETS, 'widgets']]) {
    assert.ok(ids(list, 'datacentre', key).every(id => id.startsWith('dc.')), key)
    for (const template of ['medical', 'marsa', 'adnoc', 'neutral']) assert.ok(ids(list, template, key).every(id => !id.startsWith('dc.')), template)
  }
  assert.deepEqual(ids(M.DASHBOARD_KPIS, 'datacentre', 'cards').slice(0, 2), ['dc.ov.it', 'dc.ov.pue'])
  assert.ok(ids(M.DASHBOARD_KPIS, 'medical', 'cards').includes('overview.energy'))
})

test('Live: each card\'s tile is on its page, and reads the very point its Map inputs opens', () => {
  const cards = dcCards(), keys = cards.map(card => M.kpiDataSource(card.id, 'datacentre', false).live?.[0]).filter(Boolean)
  const pages = ['dcSummary', 'dcPower', 'dcPq', 'dcSchem', 'dcThermalSummary', 'dcCap', 'dcCdu', 'dcGens', 'dcEff', 'dcKpi', 'dcPt', 'dcDh']
  /* each point's value is its own name, so a tile says which point it read */
  const power = Object.fromEntries(keys.map(key => [key, key]))
  const { W, E, site } = load('live', { ids: pages, links: [link('ups', 'UPS_A_01', 'OutputPower')], figures: keys, power })
  site.assets = [unit('UPS_A_01', point('OutputPower', '1kW', 'kW'))]
  const shown = Object.fromEntries(pages.flatMap(id => [...W[id](E).matchAll(/data-dashboard-kpi="([^"]+)"><span[^>]*>[^<]*<\/span>(?:<span class="dcFigV">)?<b>(.*?)<\/b>/g)].map(m => [m[1], m[2]])))
  /* counts of points, which only the demo pages draw */
  const demoOnly = /^dc\.(points\.(tot|src|kind|rec)|health\.(online|stale|offline|flat|never))$/
  for (const card of cards.filter(card => !demoOnly.test(card.id))) {
    assert.ok(card.id in shown, `${card.id} is on a Live page`)
    const key = M.kpiDataSource(card.id, 'datacentre', false).live?.[0]
    if (key) assert.equal(shown[card.id], key, card.id)
  }
})
