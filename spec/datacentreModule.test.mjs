import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

// The Data Centre plug-in module: listed and loaded only on its own template, switchable there, and removable
// without stopping a project's settings from saving.
const root = fileURLToPath(new URL('..', import.meta.url))
const bundle = await build({
  stdin: {
    contents: "export * from './lib/dashboard/setup'; export * from './lib/dashboard/catalog'; export * from './modules/registry'",
    resolveDir: root + 'src', loader: 'ts',
  },
  bundle: true, write: false, format: 'esm', platform: 'node', tsconfig: root + 'tsconfig.app.json',
})
const M = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))

const settings = (template, extra = {}, rest = {}) => ({ dashboard: { version: 1, template, mode: 'live', ...extra }, ...rest })
const OTHER_TEMPLATES = ['neutral', 'medical', 'adnoc', 'marsa']

test('no other template lists or enables Data Centre, even with the choice saved', () => {
  for (const template of OTHER_TEMPLATES) {
    const resolved = M.resolveDashboardSetup(settings(template, { modules: { datacentre: true }, startModule: 'datacentre' }))
    assert.ok(!resolved.modules.includes('datacentre'), template)
    assert.equal(resolved.startModule, 'overview', template)
    assert.equal(M.dashboardModuleListed('datacentre', template), false, template)
    assert.equal(M.dashboardModuleListed('energy', template), true, template)
  }
  assert.equal(M.dashboardModuleListed('datacentre', undefined), false)
})

test('the Data Centre template shows Overview and Data Centre, and Data Centre can be switched off', () => {
  const resolved = M.resolveDashboardSetup(settings('datacentre'))
  assert.equal(M.DASHBOARD_TEMPLATES.datacentre, 'Data Centre')
  assert.deepEqual(resolved.modules, ['overview', 'datacentre'])
  assert.equal(M.dashboardModuleListed('datacentre', 'datacentre'), true)
  assert.deepEqual(M.resolveDashboardSetup(settings('datacentre', { modules: { datacentre: false } })).modules, ['overview'])
  assert.deepEqual(M.resolveDashboardSetup(settings('datacentre', { modules: { assets: true } })).modules,
    ['overview', 'datacentre', 'assets'])
  assert.equal(M.resolveDashboardSetup(settings('datacentre', { startModule: 'datacentre' })).startModule, 'datacentre')
})

test('the Data Centre template offers Live and Demo, not Live + Demo, and never takes the ADNOC profile', () => {
  for (const [mode, expected] of [['live', 'live'], ['demo', 'demo'], ['hybrid', 'live']]) {
    assert.equal(M.resolveDashboardSetup(settings('datacentre', { mode })).mode, expected, mode)
  }
  assert.equal(M.adnocDashboard(settings('datacentre', {}, { dashboardSampleData: 'adnoc' })), false)
})

test('choices left behind by a removed module do not stop settings from saving', () => {
  const left = settings('neutral', {
    modules: { retired: true }, subpages: { 'retired.page': true }, kpis: { 'retired.kpi': false },
    startModule: 'retired', startSubpage: 'page',
  })
  assert.equal(M.dashboardSetupProblem(left), null)
  assert.equal(M.resolveDashboardSetup(left).startModule, 'overview')
  assert.equal(M.dashboardSetupProblem(settings('retired')), null)
  assert.equal(M.resolveDashboardSetup(settings('retired')), null)
})

test('choices that are wrong are still refused', () => {
  assert.match(M.dashboardSetupProblem(settings('neutral', { modules: { overview: false } })), /overview/)
  assert.match(M.dashboardSetupProblem(settings('neutral', { modules: { energy: 'yes' } })), /energy/)
  assert.match(M.dashboardSetupProblem(settings('neutral', { subpages: { 'energy.power': 1 } })), /subpage/)
  assert.match(M.dashboardSetupProblem(settings('neutral', { kpis: [] })), /KPI/)
  assert.match(M.dashboardSetupProblem(settings('neutral', { mode: 'sometimes' })), /template and data mode/)
  assert.match(M.dashboardSetupProblem(settings('neutral', { startModule: 'energy' })), /open first/)
})

test('every script the registry names is in the repository', () => {
  for (const module of M.PLUGIN_MODULES) {
    for (const script of module.scripts) assert.ok(fs.existsSync(root + script.slice(1)), script)
  }
})

function dashboardWithModule() {
  const window = {
    EKO_I18N: { en: {}, ar: {} },
    EKO_P: { WIDGETS: {} },
    EKO_C: { esc: String },
  }
  window.window = window
  const context = vm.createContext(window)
  const run = file => vm.runInContext(fs.readFileSync(root + file, 'utf8'), context, { filename: file })
  run('static/dashboard/js/layouts/nav.js')
  run('static/dashboard/modules/datacentre/module.js')
  return { window, run }
}

test('the module adds one add-on menu entry after Overview, with its page and words in both languages', () => {
  const { window, run } = dashboardWithModule()
  run('static/dashboard/modules/datacentre/module.js')   // a second load adds nothing
  const ids = window.EKO_LAYOUTS.nav.modules.map(m => m.id)
  assert.equal(ids.filter(id => id === 'datacentre').length, 1)
  assert.equal(ids[ids.indexOf('overview') + 1], 'datacentre')
  const entry = window.EKO_LAYOUTS.nav.modules.find(m => m.id === 'datacentre')
  assert.equal(entry.addon, true)
  assert.equal(entry.pageId, 'marsa-overview', 'the entry opens the Overview, as in the reference')
  assert.deepEqual(Object.keys(window.EKO_I18N.en), Object.keys(window.EKO_I18N.ar))
  assert.equal(window.EKO_I18N.en[entry.label], M.DASHBOARD_TEMPLATES.datacentre)
  // every subpage Dashboard Setup lists has its menu item, page and name, and no other
  const catalog = M.DASHBOARD_MODULES.find(m => m.id === 'datacentre').subpages
  assert.deepEqual(JSON.parse(JSON.stringify(entry.subs.map(s => s.id))), catalog.map(s => s.id))
  for (const sub of entry.subs) {
    assert.equal(window.EKO_LAYOUTS[sub.pageId].pageId, sub.pageId)
    assert.equal(window.EKO_I18N.en[sub.label], catalog.find(s => s.id === sub.id).label)
  }
})

test('Power chain is a Data Centre subpage that is on by default and can be switched off', () => {
  assert.deepEqual(M.resolveDashboardSetup(settings('datacentre')).subpages, ['datacentre.power'])
  assert.deepEqual(M.resolveDashboardSetup(settings('datacentre', { subpages: { 'datacentre.power': false } })).subpages, [])
  assert.deepEqual(M.resolveDashboardSetup(settings('medical')).subpages.filter(s => s.startsWith('datacentre')), [])
})

// The Overview, rendered with the dashboard's own helpers stubbed
function overview(mode, lang = 'en') {
  const window = {
    EKO_I18N: { en: {}, ar: {} },
    EKO_P: { WIDGETS: {} },
    EKO_C: {
      esc: String,
      alarmReturned: a => !!a.normal,
      alarmShelved: a => !!a.shelved,
      summaryShell: (E, title, inner) => title + inner,
      modShell: (E, title, lead, head, inner) => title + inner,
    },
    EKO_DATA: { marsa: { alarms: [{ id: 'other-site', asset: 'OTHER-1', sev: 'high' }], assets: [], summary: [], metrics: { x: 1 } } },
    INJECTED_PROJECT_CONFIG: { dashboard: { template: 'datacentre', mode, modules: ['overview', 'datacentre'] } },
  }
  window.window = window
  const context = vm.createContext(window)
  const run = file => vm.runInContext(fs.readFileSync(root + file, 'utf8'), context, { filename: file })
  run('static/dashboard/js/layouts/nav.js')
  for (const script of M.pluginModule('datacentre').scripts) run(script.slice(1))
  const data = window.EKO_DATA.marsa
  if (mode === 'live') Object.assign(data, { alarms: [], assets: [], metrics: {} })   // what app.js does for Live
  const E = { data, lang, nowMs: () => Date.now(), t: key => window.EKO_I18N[lang][key] ?? key }
  const layout = window.EKO_LAYOUTS['marsa-overview']
  const html = type => window.EKO_P.WIDGETS[layout.widgets.find(w => w.id === type).type](E)
  const power = window.EKO_P.WIDGETS[window.EKO_LAYOUTS['dc-power'].widgets[0].type]({ ...E, navName: () => 'Power chain' })
  return { window, data, layout, summary: html('summary'), panel: html('panel'), power }
}

const rowsOf = html => [...html.matchAll(/<span class="ekNNName" dir="ltr">([^<]*)<\/span>/g)].map(m => m[1])

test('Demo: the Overview shows the site status, the equipment not normal, the halls and the root alarms', () => {
  const { data, layout, summary, panel } = overview('demo')
  assert.equal(layout.archetype, 'categoryLanding')
  assert.ok(!data.alarms.some(a => a.asset === 'OTHER-1'), 'the other sample site is replaced')
  const active = data.alarms.filter(a => !a.shelved)
  assert.deepEqual(['critical', 'high', 'medium'].map(sev => active.filter(a => a.sev === sev).length), [1, 17, 4])
  assert.equal(active.filter(a => !a.ack).length, 18)
  assert.deepEqual(rowsOf(panel),
    ['CH-DC-GF-03', 'FAN-DC-RF-07', 'CH-DC-GF-05', 'UPS-2B', 'RK-DC-H2-B12', 'PDU-H1E-B', 'ACU-DC-GF-01'])
  assert.match(summary, /Data Hall 2 East: 16 not acknowledged in EKO/)
  assert.match(summary, /data-tone="critical"[^>]*><\/span>Chillers/)
  assert.match(summary, /data-tone="ok"[^>]*><\/span>Generators/)
  assert.match(summary, /data-tone="neutral"[^>]*><\/span>Hall feeds/)
  assert.match(panel, /A feed only \(planned\)/)
  assert.match(panel, /Hottest inlet 31\.1 °C · 16 alarms/)
  assert.match(panel, /18 critical and high: 16 raised after the CH-DC-GF-03 alarm; FAN-DC-RF-07 on its own/)
  assert.doesNotMatch(panel, /Alarm Center,/, 'no button to a page that is switched off')
})

test('Demo: Power chain shows the banner, the four redundancy tiles and every unit of the chain', () => {
  const { power, data } = overview('demo')
  const banner = power.slice(power.indexOf('dcBanner'), power.indexOf('dcTiles'))
  assert.match(banner, /data-sev="critical"/)
  assert.deepEqual([...banner.matchAll(/data-asset="([^"]+)"/g)].map(m => m[1]), ['CH-DC-GF-03', 'UPS-2B', 'PDU-H1E-B'])
  assert.match(power, /N\+1 since \d\d:\d\d \(CH-DC-GF-03 tripped\), was N\+2/)
  assert.match(power, /Data Hall 1 East on A only, \d\d:\d\d to \d\d:\d\d \(WO-7299\)/)
  for (const text of ['UTIL-01', '3,454 of 6,500 kW', 'Generators 12 of 12', 'feed A · 1,552 kW in', '805 kW, 37% · feed A', 'battery 25 min',
    'Planned · WO-7299', '536 kW · A feed only', '748 of 1,000 kW']) assert.ok(power.includes(text), text)
  // a unit in the drawing opens a record the asset panel knows
  for (const [, id] of power.matchAll(/data-act="openAsset" data-asset="([^"]+)"/g)) assert.ok(data.assets.some(a => a.id === id), id)
})

test('Live: nothing from the demo or another site is shown', () => {
  const { data, summary, panel, power } = overview('live')
  assert.match(power, /Not configured/)
  assert.doesNotMatch(power, /UTIL|UPS-|Data Hall/)
  assert.equal(data.dataCentre, undefined)
  assert.match(summary, /Not configured/)
  assert.match(panel, /Not configured/)
  assert.match(panel, /No equipment out of its normal state/)
  assert.doesNotMatch(summary + panel, /DC-GF|Data Hall|2\.38|Demo data/)
})

test('Overview text has both languages and no dashes or exclamation marks the client rules out', () => {
  const { window } = overview('demo', 'ar')
  assert.deepEqual(Object.keys(window.EKO_I18N.en), Object.keys(window.EKO_I18N.ar))
  const folder = root + 'static/dashboard/modules/datacentre/'
  const words = Object.values(window.EKO_I18N.en).concat(Object.values(window.EKO_I18N.ar)).join('\n')
  assert.doesNotMatch(words, /[—–!]/)
  const code = fs.readFileSync(folder + 'demo-data.js', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const texts = code.match(/'[^'\n]*'/g).join('\n')
  assert.doesNotMatch(texts, /[—–!]/)
  assert.doesNotMatch(fs.readFileSync(folder + 'module.js', 'utf8'), /DC-GF|Data Hall \d|UPS-2B|2\.38/, 'sample names stay in demo-data.js')
})
