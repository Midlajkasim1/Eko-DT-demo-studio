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

test('the Data Centre template is Live only and never takes the ADNOC profile', () => {
  for (const mode of ['demo', 'hybrid']) {
    assert.equal(M.resolveDashboardSetup(settings('datacentre', { mode })).mode, 'live', mode)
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
  assert.equal(window.EKO_LAYOUTS[entry.pageId].pageId, entry.pageId)
  assert.deepEqual(Object.keys(window.EKO_I18N.en), Object.keys(window.EKO_I18N.ar))
  assert.equal(window.EKO_I18N.en[entry.label], M.DASHBOARD_TEMPLATES.datacentre)

  const type = window.EKO_LAYOUTS[entry.pageId].widgets[0].type
  const html = window.EKO_P.WIDGETS[type]({ navName: () => 'Data Centre', t: key => window.EKO_I18N.en[key] })
  assert.match(html, /Data Centre/)
  assert.match(html, /No Data Centre pages are available yet/)
})
