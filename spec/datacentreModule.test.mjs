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

test('the Data Centre template shows Overview, Data Centre, its Alarm Center and the four pages of the demo, and each can be switched off', () => {
  const resolved = M.resolveDashboardSetup(settings('datacentre'))
  assert.equal(M.DASHBOARD_TEMPLATES.datacentre, 'Data Centre')
  const four = ['alarm-center', 'systems', 'assets', 'maintenance', 'security']
  assert.deepEqual([...resolved.modules].sort(), ['overview', 'datacentre', ...four].sort())
  assert.equal(M.dashboardModuleListed('datacentre', 'datacentre'), true)
  const off = Object.fromEntries(four.map(id => [id, false]))
  assert.deepEqual(M.resolveDashboardSetup(settings('datacentre', { modules: { datacentre: false, ...off } })).modules, ['overview'])
  assert.deepEqual(M.resolveDashboardSetup(settings('datacentre', { modules: { ...off, assets: true } })).modules,
    ['overview', 'datacentre', 'assets'])
  assert.equal(M.resolveDashboardSetup(settings('datacentre', { startModule: 'datacentre' })).startModule, 'datacentre')
})

test('the Data Centre template offers Live, Demo and Live + Demo, and never takes the ADNOC profile', () => {
  for (const [mode, expected] of [['live', 'live'], ['demo', 'demo'], ['hybrid', 'hybrid']]) {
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

test('Alarm Center: its own menu entry by default, or inside Data Centre; one place only, and switching keeps it on or off', () => {
  const resolve = extra => M.resolveDashboardSetup(settings('datacentre', extra))
  const own = resolve()
  assert.equal(own.alarmCenterPlace, 'menu')
  assert.ok(own.modules.includes('alarm-center'))
  assert.ok(!own.subpages.includes('datacentre.triage'))
  const inside = resolve({ alarmCenterPlace: 'module' })
  assert.ok(!inside.modules.includes('alarm-center'))
  assert.ok(inside.subpages.includes('datacentre.triage'))
  assert.match(M.dashboardSetupProblem(settings('datacentre', { alarmCenterPlace: 'sideways' })), /Alarm Center/)
  for (const template of OTHER_TEMPLATES) assert.equal(M.resolveDashboardSetup(settings(template)).alarmCenterPlace, undefined, template)
  /* moved, it stays off and locked as it was */
  const s = settings('datacentre', { modules: { 'alarm-center': false } })
  const moved = M.moveAlarmCenter(s, s.dashboard, 'module')
  assert.equal(moved.alarmCenterPlace, 'module')
  assert.equal(moved.subpages['datacentre.triage'], false)
  assert.ok(!M.resolveDashboardSetup({ dashboard: moved }).subpages.includes('datacentre.triage'))
  const back = M.moveAlarmCenter({ dashboard: moved }, { ...moved, subpages: { 'datacentre.triage': true } }, 'menu')
  assert.equal(back.modules['alarm-center'], true)
  const lockedIn = settings('datacentre', { alarmCenterPlace: 'module', lockedPages: ['datacentre.triage'] })
  assert.deepEqual(M.moveAlarmCenter(lockedIn, lockedIn.dashboard, 'menu').lockedPages, ['alarm-center'])
  /* its widgets go with it in Dashboard Setup, and with the Alarm Center page in the menu they stay on when Data Centre is off */
  const widgets = (module, place) => M.templateContent(M.DASHBOARD_WIDGETS, module, 'datacentre', place).flatMap(g => g.widgets).map(w => w.id)
  assert.ok(widgets('alarm-center').includes('dc.triage.w.filters'))
  assert.ok(!widgets('datacentre').includes('dc.triage.w.filters'))
  assert.ok(widgets('datacentre', 'module').includes('dc.triage.w.filters'))
  assert.ok(!resolve({ modules: { datacentre: false } }).hiddenKpis.includes('dc.triage.w.shelved'))
  /* Dashboard Setup reads the resolved setup: there the widgets' parent is the Alarm Center page, which is on */
  assert.equal(M.disabledDashboardItemParent('dc.triage.w.shelved', resolve(), undefined), undefined)
  assert.equal(M.disabledDashboardItemParent('dc.triage.w.shelved', resolve({ modules: { 'alarm-center': false } }), undefined), 'alarm-center')
  assert.ok(resolve({ modules: { 'alarm-center': false } }).hiddenKpis.includes('dc.triage.w.shelved'))
  assert.ok(resolve({ alarmCenterPlace: 'module', subpages: { 'datacentre.triage': false } }).hiddenKpis.includes('dc.triage.w.shelved'))
})

test('Alarm Center in the menu: the menu entry opens the Data Centre page in Demo and the project\'s list in Live; inside, there is one entry', () => {
  const nav = dashboard => {
    const window = { EKO_I18N: { en: {}, ar: {} }, EKO_P: { WIDGETS: {} }, EKO_C: { esc: String }, INJECTED_PROJECT_CONFIG: { dashboard } }
    window.window = window
    const context = vm.createContext(window)
    for (const file of ['static/dashboard/js/layouts/nav.js', 'static/dashboard/modules/datacentre/module.js']) vm.runInContext(fs.readFileSync(root + file, 'utf8'), context)
    const modules = window.EKO_LAYOUTS.nav.modules
    return { centre: modules.find(m => m.id === 'alarm-center'), subs: modules.find(m => m.id === 'datacentre').subs.map(s => s.id) }
  }
  const base = { template: 'datacentre', modules: ['overview', 'datacentre', 'alarm-center'] }
  const demo = nav({ ...base, mode: 'demo', alarmCenterPlace: 'menu' })
  assert.equal(demo.centre.pageId, 'dc-triage')
  assert.ok(!demo.subs.includes('triage'))
  assert.equal(nav({ ...base, mode: 'live', alarmCenterPlace: 'menu' }).centre.pageId, 'alarm-center')
  const inside = nav({ ...base, modules: ['overview', 'datacentre'], subpages: ['datacentre.triage'], mode: 'live', alarmCenterPlace: 'module' })
  assert.equal(inside.centre, undefined)
  assert.ok(inside.subs.includes('triage'))
})

test('Dashboard Setup: a page\'s KPIs and widgets filter to one subpage, or the page itself, and together they are the whole list', () => {
  const each = (groups, items, rebuild) => {
    for (const page of M.DASHBOARD_MODULES) {
      for (const template of ['medical', 'adnoc', 'marsa', 'neutral', 'datacentre']) {
        const list = groups(page.id, template), all = M.groupsOnSubpage(page, list, items, '', rebuild).flatMap(items).map(x => x.id)
        const parts = [M.MAIN_PAGE, ...page.subpages.map(sub => sub.id)].flatMap(sub => M.groupsOnSubpage(page, list, items, sub, rebuild).flatMap(items).map(x => x.id))
        assert.deepEqual([...parts].sort(), [...all].sort(), `${template} ${page.id}`)
      }
    }
  }
  each((page, template) => M.templateContent(M.DASHBOARD_KPIS, page, template), g => g.cards, (g, cards) => ({ ...g, cards }))
  each((page, template) => M.templateContent(M.DASHBOARD_WIDGETS, page, template), g => g.widgets, (g, widgets) => ({ ...g, widgets }))
  const dc = M.DASHBOARD_MODULES.find(page => page.id === 'datacentre')
  const ids = sub => M.groupsOnSubpage(dc, M.templateContent(M.DASHBOARD_KPIS, 'datacentre', 'datacentre'), g => g.cards, sub, (g, cards) => ({ ...g, cards })).flatMap(g => g.cards).map(c => c.label)
  assert.deepEqual(ids('capacity').slice(0, 4), ['Site IT load', 'Most loaded hall', 'Days to 80 percent power', 'Stranded capacity'])
  const widgets = sub => M.groupsOnSubpage(dc, M.templateContent(M.DASHBOARD_WIDGETS, 'datacentre', 'datacentre'), g => g.widgets, sub, (g, widgets) => ({ ...g, widgets })).flatMap(g => g.widgets).map(w => w.id)
  assert.deepEqual(widgets('power'), ['dc.power.w.chain', 'dc.power.w.events'])
  assert.ok(widgets(M.MAIN_PAGE).includes('dc.w.chiller'), 'the equipment tables are on the page itself')
  /* the Alarm Center in the menu is a page of its own, with no subpages: its widgets are its main page's */
  const ac = M.DASHBOARD_MODULES.find(page => page.id === 'alarm-center')
  assert.equal(M.contentSubpage(ac, { subpage: 'triage' }), M.MAIN_PAGE)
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

test('Power chain, Power quality, Schematic, Thermal, Alarm Center, Capacity, Generators and KPIs are Data Centre subpages that are on by default and can be switched off', () => {
  /* the Alarm Center is a subpage while it is kept inside Data Centre */
  const subs = extra => M.resolveDashboardSetup(settings('datacentre', { alarmCenterPlace: 'module', ...extra })).subpages.filter(id => id.startsWith('datacentre.'))
  assert.deepEqual(subs(), ['datacentre.power', 'datacentre.pq', 'datacentre.schem', 'datacentre.thermal', 'datacentre.triage', 'datacentre.capacity', 'datacentre.cdu', 'datacentre.gens', 'datacentre.eff', 'datacentre.kpi', 'datacentre.cfd', 'datacentre.corr', 'datacentre.points', 'datacentre.rc', 'datacentre.health'])
  assert.deepEqual(subs({ subpages: { 'datacentre.power': false } }), ['datacentre.pq', 'datacentre.schem', 'datacentre.thermal', 'datacentre.triage', 'datacentre.capacity', 'datacentre.cdu', 'datacentre.gens', 'datacentre.eff', 'datacentre.kpi', 'datacentre.cfd', 'datacentre.corr', 'datacentre.points', 'datacentre.rc', 'datacentre.health'])
  assert.deepEqual(subs({ subpages: { 'datacentre.triage': false } }), ['datacentre.power', 'datacentre.pq', 'datacentre.schem', 'datacentre.thermal', 'datacentre.capacity', 'datacentre.cdu', 'datacentre.gens', 'datacentre.eff', 'datacentre.kpi', 'datacentre.cfd', 'datacentre.corr', 'datacentre.points', 'datacentre.rc', 'datacentre.health'])
  assert.deepEqual(subs({ subpages: { 'datacentre.gens': false } }), ['datacentre.power', 'datacentre.pq', 'datacentre.schem', 'datacentre.thermal', 'datacentre.triage', 'datacentre.capacity', 'datacentre.cdu', 'datacentre.eff', 'datacentre.kpi', 'datacentre.cfd', 'datacentre.corr', 'datacentre.points', 'datacentre.rc', 'datacentre.health'])
  assert.deepEqual(M.resolveDashboardSetup(settings('medical')).subpages.filter(s => s.startsWith('datacentre')), [])
})

// The Overview, rendered with the dashboard's own helpers stubbed
function overview(mode, lang = 'en', document, more) {
  const window = {
    EKO_I18N: { en: {}, ar: {} },
    EKO_P: { WIDGETS: {} },
    EKO_C: {
      esc: String,
      alarmReturned: a => !!a.normal,
      alarmShelved: a => !!a.shelved,
      summaryShell: (E, title, inner) => title + inner,
      modShell: (E, title, lead, head, inner) => title + inner,
      ...more,
    },
    EKO_DATA: { marsa: { alarms: [{ id: 'other-site', asset: 'OTHER-1', sev: 'high' }], assets: [], summary: [], metrics: { x: 1 } } },
    INJECTED_PROJECT_CONFIG: { dashboard: { template: 'datacentre', mode, modules: ['overview', 'datacentre'] } },
  }
  window.window = window
  if (document) window.document = document
  const context = vm.createContext(window)
  const run = file => vm.runInContext(fs.readFileSync(root + file, 'utf8'), context, { filename: file })
  run('static/dashboard/js/layouts/nav.js')
  for (const script of M.pluginModule('datacentre').scripts) run(script.slice(1))
  const data = window.EKO_DATA.marsa
  if (mode === 'live') Object.assign(data, { alarms: [], assets: [], metrics: {} })   // what app.js does for Live
  const E = { data, lang, state: {}, nowMs: () => Date.now(), t: key => window.EKO_I18N[lang][key] ?? key }
  const layout = window.EKO_LAYOUTS['marsa-overview']
  const html = type => window.EKO_P.WIDGETS[layout.widgets.find(w => w.id === type).type](E)
  const powerAt = state => window.EKO_P.WIDGETS[window.EKO_LAYOUTS['dc-power'].widgets[0].type]({ ...E, state, navName: () => 'Power chain' })
  const power = powerAt({})
  const thermal = state => {
    const doc = window.EKO_LAYOUTS['dc-thermal'], at = { ...E, state }
    return ['summary', 'panel'].map(id => window.EKO_P.WIDGETS[doc.widgets.find(w => w.id === id).type](at)).join('\n')
  }
  const pqAt = state => window.EKO_P.WIDGETS[window.EKO_LAYOUTS['dc-pq'].widgets[0].type]({ ...E, state })
  const triageAt = state => {
    const doc = window.EKO_LAYOUTS['dc-triage'], at = { ...E, state }
    return Object.fromEntries(['summary', 'panel'].map(id => [id, window.EKO_P.WIDGETS[doc.widgets.find(w => w.id === id).type](at)]))
  }
  const gensAt = state => window.EKO_P.WIDGETS[window.EKO_LAYOUTS['dc-gens'].widgets[0].type]({ ...E, state, navName: () => 'Generators' })
  const schemAt = state => window.EKO_P.WIDGETS[window.EKO_LAYOUTS['dc-schem'].widgets[0].type]({ ...E, state })
  const capAt = state => window.EKO_P.WIDGETS[window.EKO_LAYOUTS['dc-capacity'].widgets[0].type]({ ...E, state })
  const effAt = (state, nowMs) => window.EKO_P.WIDGETS[window.EKO_LAYOUTS['dc-eff'].widgets[0].type]({ ...E, state, nowMs: nowMs || E.nowMs })
  const effRules = nowMs => window.EKO_DC_EF.rules({ ...E, nowMs: () => nowMs })
  const rcAt = (state, nowMs) => window.EKO_P.WIDGETS[window.EKO_LAYOUTS['dc-rc'].widgets[0].type]({ ...E, state, nowMs: nowMs || E.nowMs })
  const dhAt = (state, nowMs) => window.EKO_P.WIDGETS[window.EKO_LAYOUTS['dc-health'].widgets[0].type]({ ...E, state, nowMs: nowMs || E.nowMs })
  const coAt = (state, nowMs) => window.EKO_P.WIDGETS[window.EKO_LAYOUTS['dc-corr'].widgets[0].type]({ ...E, state, nowMs: nowMs || E.nowMs })
  const ptAt = (state) => window.EKO_P.WIDGETS[window.EKO_LAYOUTS['dc-points'].widgets[0].type]({ ...E, state })
  const kpiAt = (state, nowMs) => window.EKO_P.WIDGETS[window.EKO_LAYOUTS['dc-kpi'].widgets[0].type]({ ...E, state, nowMs: nowMs || E.nowMs })
  const cduAt = (state, nowMs) => window.EKO_P.WIDGETS[window.EKO_LAYOUTS['dc-cdu'].widgets[0].type]({ ...E, state, nowMs: nowMs || E.nowMs })
  return { window, data, layout, summary: html('summary'), panel: html('panel'), power, powerAt, thermal, pqAt, triageAt, gensAt, schemAt, capAt, kpiAt, effAt, effRules, rcAt, dhAt, coAt, ptAt, cduAt, E }
}

test('every Demo switch in Dashboard Setup is on a page, and each page\'s are listed in the order it shows them', () => {
  const { window, E } = overview('demo', 'en', undefined, { kpiAttrs: id => ` data-dashboard-kpi="${id}"` })
  const draw = (page, state = {}) => window.EKO_LAYOUTS[page].widgets.filter(w => window.EKO_P.WIDGETS[w.type])
    .map(w => window.EKO_P.WIDGETS[w.type]({ ...E, state, navName: () => 'Page' })).join('')
  const views = [['marsa-overview'], ['dc-power'], ['dc-power', { dcPcTab: 'events' }], ['dc-pq'], ['dc-schem'], ['dc-thermal'], ['dc-triage'], ['dc-capacity'], ['dc-cdu'],
    ['dc-gens'], ['dc-eff'], ['dc-eff', { dcEfTab: 'rules' }], ['dc-kpi', { dcKpTab: 'energy' }], ['dc-kpi', { dcKpTab: 'thermal' }], ['dc-kpi', { dcKpTab: 'util' }],
    ['dc-kpi', { dcKpTab: 'water' }], ['dc-cfd'], ['dc-corr'], ['dc-points'], ['dc-rc'], ['dc-health']]
  const drawn = [...new Set(views.flatMap(([page, state]) => [...draw(page, state).matchAll(/data-dashboard-kpi="([^"]+)"/g)].map(m => m[1])))]
  const groups = ['overview', 'datacentre', 'alarm-center'].flatMap(module => [
    ...M.templateContent(M.DASHBOARD_KPIS, module, 'datacentre').map(group => group.cards),
    ...M.templateContent(M.DASHBOARD_WIDGETS, module, 'datacentre').map(group => group.widgets)])
  const listed = new Set(groups.flat().map(item => item.id))
  assert.deepEqual(drawn.filter(id => !listed.has(id)), [], 'a page draws nothing Setup does not list')
  for (const group of groups) {
    const demo = group.filter(item => !item.availability && !item.id.startsWith('dc.w.')).map(item => item.id)
    assert.deepEqual(demo.filter(id => !drawn.includes(id)), [], 'listed, but on no page')
    assert.deepEqual(drawn.filter(id => demo.includes(id)), demo, 'the order on the page')
  }
})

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
  assert.match(panel, /data-sub="triage" data-page="dc-triage">Alarm Center, 22 active/)
})

test('Demo: Power chain shows the banner, the four redundancy tiles and every unit of the chain', () => {
  const { power, powerAt, data } = overview('demo')
  const banner = power.slice(power.indexOf('dcBanner'), power.indexOf('dcTiles'))
  assert.match(banner, /data-sev="critical"/)
  assert.deepEqual([...banner.matchAll(/data-asset="([^"]+)"/g)].map(m => m[1]), ['CH-DC-GF-03', 'UPS-2B', 'PDU-H1E-B'])
  assert.match(power, /N\+1 since \d\d:\d\d \(CH-DC-GF-03 tripped\), was N\+2/)
  assert.match(power, /Data Hall 1 East on A only, \d\d:\d\d to \d\d:\d\d \(WO-7299\)/)
  for (const text of ['UTIL-01', '3,454 of 6,500 kW', 'Generators 12 of 12', 'feed A · 1,552 kW in', '805 kW, 37% · feed A', 'battery 25 min',
    'Planned · WO-7299', '536 kW · A feed only', '748 of 1,000 kW']) assert.ok(power.includes(text), text)
  // a unit in the drawing opens a record the asset panel knows
  for (const [, id] of power.matchAll(/data-act="openAsset" data-asset="([^"]+)"/g)) assert.ok(data.assets.some(a => a.id === id), id)
  // a box opens its card, a hall box its own: each names something the data knows
  for (const [, id] of power.matchAll(/data-act="dcNode" data-v="([^"]+)"/g)) assert.ok(data.assets.some(a => a.id === id), id)
  assert.equal((power.match(/data-act="dcNode"/g) || []).length, 28)
  assert.equal((power.match(/data-act="dcHallCard"/g) || []).length, 4)
  const card = state => /<aside class="dcNc[\s\S]*?<\/aside>/.exec(powerAt(state))[0]
  const words = state => card(state).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  assert.doesNotMatch(power, /class="dcNc /, 'no card until a box is pressed')
  assert.equal(words({ dcNd: 'UTIL-01' }), 'Node × UTIL-01 Utility incomer (sensor point, not a model element) 3,454 of 6,500 kW No alarm on this node Details Open in schematic No model object What if this node is out')
  assert.match(card({ dcNd: 'UTIL-01' }), /data-act="openAsset" data-asset="UTIL-01"/)
  assert.match(words({ dcNd: 'UPS-2B' }), /UPS system, feed B \(assumed\) 672 kW, 31% · feed B battery 25 min UPS battery string out of service/)
  assert.match(words({ dcNd: 'PDU-H1E-B' }), /PDU for Data Hall 1 East, feed B \(assumed\) Planned · WO-7299/)
  assert.match(words({ dcNd: 'GEN-DC-GF-04' }), /Standby generator \(assumed\) Standing by 80% · 1,592 L .* Generators /)
  assert.doesNotMatch(card({ dcNd: 'ATS-M' }), /openAsset|Details/, 'the assumed switch has no record to open')
  assert.match(words({ dcHc: 'H1E' }), /Hall × Data Hall 1 East Feed A only 536 of 1,000 kW · Hottest rack inlet 22\.8 °C, band 18 to 27 Open in Thermal/)
  assert.match(words({ dcHc: 'H2E' }), /Feeds A and B available/)
  assert.match(powerAt({ dcNd: 'UPS-2B' }), /data-act="dcNode" data-v="UPS-2B" data-sel="1"/)
  assert.match(powerAt({ dcPcTab: 'single', dcNd: 'UTIL-01' }), /class="dcNc /)
  assert.doesNotMatch(powerAt({ dcPcTab: 'events', dcNd: 'UTIL-01' }), /class="dcNc /)
})

test('Demo: Power chain has its three tabs, a rack trace on both drawings and the power events ladder', () => {
  const { power, powerAt, data } = overview('demo')
  assert.deepEqual([...power.matchAll(/class="pftab" role="tab" aria-selected="(\w+)" data-act="dcPcTab" data-v="(\w+)"/g)].map(m => m[2] + ':' + m[1]),
    ['chain:true', 'single:false', 'events:false'])
  assert.match(power, /Trace a rack/)
  assert.match(power, /data-chg="dcTrRow" aria-label="Row" disabled/, 'Row waits for a room')
  for (const v of ['fit', 'out', 'in', 'reset']) assert.match(power, new RegExp(`data-act="dcZoom" data-v="${v}"`))
  assert.doesNotMatch(power, /data-trace=|Rack feed trace/)

  // a rack on one feed in a work window: path A lit and available, path B isolated under its work order
  const trace = powerAt({ dcTrace: 'RK-DC-H1-D01' })
  assert.match(trace, /data-trace="1"/)
  assert.match(trace, /Rack feed trace/)
  assert.match(trace, /One path only \(B open: maintenance window\)/)
  assert.match(trace, /Path A\s*<span>available<\/span>/)
  assert.match(trace, /Path B\s*<span>isolated \(planned, WO-7299\)<\/span>/)
  assert.match(trace, /UPS-1A<\/bdi> › <bdi class="dcId">PDU-H1E-A<\/bdi><\/span><b>closed · 544 kW · 49%/)
  assert.match(trace, /B feed isolated \d\d:\d\d to \d\d:\d\d \(WO-7299\)/)
  assert.match(trace, /<option value="H1E" selected>/)
  assert.match(trace, /<option value="RK-DC-H1-D01" selected>/)
  assert.match(trace, /data-v="UTIL-01"[^>]*data-path="AB"/, 'the utility feeds both paths')
  for (const id of ['ATS-A', 'UPS-1A', 'PDU-H1E-A']) assert.match(trace, new RegExp(`data-v="${id}"[^>]*data-path="A"`), id)
  assert.match(trace, /data-v="PDU-H1E-B"[^>]*data-path="B"/)
  assert.doesNotMatch(trace, /data-v="UPS-2A"[^>]*data-path/, 'a unit off the paths is not lit')
  // the rack's two strips add up to the rack, and the racks of a hall to the hall's IT load
  const racks = data.dataCentre.thermal.halls.find(h => h.hall === 'H2W').rows.flatMap(r => r.racks)
  assert.ok(Math.abs(racks.reduce((a, k) => a + k.kw, 0) - 577) < 3)
  assert.match(powerAt({ dcTrace: 'RK-DC-H2-E15' }), /Both paths available/)

  // the single line: the assumed MV side, the transformers, the breakers as read, the same trace
  const single = powerAt({ dcPcTab: 'single', dcTrace: 'RK-DC-H1-D01' })
  assert.match(single, /Simplified single line; ratings assumed/)
  for (const text of ['3,454 kW, sum of LV boards (MV not metered)', 'TX-A 11 kV / 400 V', 'BC-LV', 'CB-GEN', 'inferred from ATS-A, ATS-B',
    'Main LV board, 400 V', 'Generator bus', '906 kW, mechanical board meters', 'Rack feed trace']) assert.ok(single.includes(text), text)
  assert.equal((single.match(/class="dcBrk"/g) || []).length, 7)
  assert.equal((single.match(/class="dcBrk dcBrkOpen"/g) || []).length, 1)
  assert.match(single, /data-trace="1"/)

  // the events tab: one event, its ladder of ten steps, and what EKO showed at each read
  const events = powerAt({ dcPcTab: 'events', dcTrace: 'RK-DC-H1-D01' })
  assert.doesNotMatch(events, /Rack feed trace|Trace a rack/)
  assert.match(events, /1 event in the last 24 hours/)
  assert.match(events, /Utility lost at UTIL-01 for 2 min 26 s; generators carried the site \d\d:\d\d to \d\d:\d\d; no PDU alarm recorded/)
  assert.equal((events.match(/<tr><td>\d+<\/td>/g) || []).length, 10)
  assert.doesNotMatch(events, /dcEvGrp/)
  const showed = powerAt({ dcPcTab: 'events', dcEvShowed: true })
  assert.match(showed, /EKO showed steps 1 to 7 at once/)
  assert.doesNotMatch(powerAt({ dcPcTab: 'events', dcEvShut: true }), /dcLadder/)
})

test('Demo: Thermal lists the halls, the hot row and the racks of a row, and agrees with the Overview', () => {
  const { thermal, data, panel } = overview('demo')
  const site = thermal({})
  assert.match(site, /Data Hall 2 East<\/span><b>31\.1 °C<\/b>/)
  assert.match(site, /15 racks above the envelope/)
  assert.equal((site.match(/within the envelope/g) || []).length, 3)
  assert.match(site, /Data Hall 2 East, Row E<\/span><b>31\.1 °C<\/b>/)
  assert.match(site, /RK-DC-H2-E15 · 5 rose more than 5 K in 15 min \(last hour\)/)
  // every hall's hottest rack is the figure its Overview card shows (a hall on one planned feed shows that line instead)
  for (const hall of data.dataCentre.halls.filter(h => h.feeds.length > 1)) assert.ok(panel.includes(`Hottest inlet ${hall.inletC.toFixed(1)} °C`), hall.id)

  const hall = thermal({ dcHall: 'H2E' })
  assert.match(hall, /Choose a row/)
  assert.match(hall, /21\.8 °C · limit 21\.0 °C · above its limit/)
  assert.match(hall, /Chillers running<\/span><b>4 of 6/)
  const row = thermal({ dcHall: 'H2E', dcRow: 'E' })
  assert.equal((row.match(/class="dcRack"/g) || []).length, 30)
  assert.equal((row.match(/class="dcRack" data-band="(high|crit)"/g) || []).length, 15)
  assert.equal((row.match(/data-rose="1"/g) || []).length, 5)
  for (const [, id] of row.matchAll(/data-act="dcRack" data-v="([^"]+)"/g)) assert.ok(data.assets.some(a => a.id === id), id)
  assert.match(thermal({ dcHall: 'H2W', dcRow: 'B' }), /data-band="stale"[^>]*data-v="RK-DC-H2-B12"/)
})

const textOf = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()

test('Demo: Power quality leaves the 07:12 disturbance out of every feed\'s voltage THD maximum, with a ring where its 10 minute value is', () => {
  const pq = overview('demo').pqAt({}), t = textOf(pq)
  const max = id => (t.match(new RegExp(id + ' 1 interruption[^%]*?([\\d.]+) % ')) || [])[1]
  assert.deepEqual(['UTIL-01', 'ATS-A', 'ATS-B', 'ATS-M', 'UPS-1A', 'UPS-1B', 'UPS-2A', 'UPS-2B'].map(max), ['2.4', '2.8', '2.8', '3.4', '2.8', '2.8', '2.8', '2.8'], 'no feed shows the 4 % reading of the disturbance')
  assert.ok((pq.match(/class="dcPqFl"/g) || []).length >= 8, 'a ring on each feed where its value was flagged')
})

test('Demo: Power quality groups the meter events, places them on the ITIC curve and shows the harmonics', () => {
  const { pqAt, powerAt, window } = overview('demo')
  const pq = pqAt({})
  assert.equal(window.EKO_LAYOUTS['dc-pq'].archetype, 'detailPage')
  // the title line and the UPS ride through, from the UPS records of the power event
  assert.match(textOf(pq), /Finding 1 event outside the ITIC envelope: \d\d:\d\d interruption, reached 8 feeds\./)
  const ride = textOf(pq).match(/UPS-1A, 1B, 2A and 2B carried the IT load on battery from (\d\d):(\d\d):(\d\d) to (\d\d):(\d\d):(\d\d) \(UPS records\)/)
  assert.ok(ride, 'ride through line')
  const sec = (h, m, s) => (+h * 3600 + +m * 60 + +s)
  assert.equal((sec(ride[4], ride[5], ride[6]) - sec(ride[1], ride[2], ride[3]) + 86400) % 86400, 30)
  // the synopsis: one row a feed, the UPS inputs carried
  assert.equal((pq.match(/<tr data-feed="[^"]+" data-out=/g) || []).length, 8)
  assert.equal((pq.match(/UPS on battery, IT load carried/g) || []).length, 4)
  assert.match(textOf(pq), /UTIL-01 1 interruption 1 sag Interruption, 2 min 26 s 2\.4 %/)
  assert.match(textOf(pq), /ATS-M 1 interruption 6 sags/)
  // the events: a disturbance on several feeds is one row, repeats on one feed are one row, the newest first
  const rows = [...pq.matchAll(/class="dcPqEr[^"]*" data-row="([^"]+)" data-kind="(\w+)" data-out="(\d)" data-n="(\d+)"/g)].map(m => m.slice(1).join(':'))
  assert.deepEqual(rows, ['pq-m5:noise:0:5', 'pq-d1:dist:1:8', 'pq-u1:one:0:1', 'pq-b1:dist:0:3', 'pq-s1:one:0:1', 'pq-a1:dist:0:8'])
  assert.match(textOf(pq), /Interruption, sustained after an undervoltage 2 min 26 s 0 % residual Outside 7 feeds/)
  assert.match(textOf(pq), /Repeated × 5/)
  assert.equal((pq.match(/data-act="dcWhOpen"/g) || []).length, 1, 'What happened on the row of the power event only')
  assert.equal((pq.match(/data-act="dcPqWave" aria-disabled="true"/g) || []).length, 6)
  // the ITIC chart: one dot for the feeds or repeats with the same depth and length; outside is a finding ring
  const dots = [...pq.matchAll(/data-dot="([^"]+)"[^>]*data-out="(\d)"/g)].map(m => m[1] + ':' + m[2])
  assert.deepEqual(dots, ['pq-m5-0:0', 'pq-d1-0:1', 'pq-d1-1:1', 'pq-u1-0:0', 'pq-b1-0:0', 'pq-s1-0:0', 'pq-a1-0:0'])
  assert.deepEqual([...pq.matchAll(/class="dcPqN">×(\d+)</g)].map(m => +m[1]), [5, 7, 3, 8])
  // harmonics: the IEEE 519 references at the point of common coupling (UTIL-01) only
  assert.equal((pq.match(/class="dcPqRl"/g) || []).length, 2)
  assert.match(pq, /ref\. 8 %/)
  assert.match(pq, /TDD ref\. 5 %/)
  assert.equal((pq.match(/IEEE 519 applies at UTIL-01/g) || []).length, 14)
  // a grouped row opens to its events
  const open = pqAt({ dcPqOpen: 'pq-b1' })
  assert.equal((open.match(/<tr data-ev=/g) || []).length, 3)
  assert.match(open, /aria-expanded="true" data-tip="UPS-1B, UPS-2B" aria-label="Hide the events of/)
  // the two pages open each other
  assert.match(powerAt({ dcPcTab: 'events' }), /data-act="dcPqSee" data-v="pq-d1"[^>]*>See power quality</)
  const entry = window.EKO_LAYOUTS.nav.modules.find(m => m.id === 'datacentre')
  entry.subs.find(s => s.id === 'pq').locked = true
  assert.doesNotMatch(powerAt({ dcPcTab: 'events' }), /See power quality/, 'no link to a page that is switched off')
  entry.subs.find(s => s.id === 'power').locked = true
  assert.doesNotMatch(pqAt({}), /dcPqWhat/)
})

test('Demo: Power quality in Arabic counts one, two and several with their own words', () => {
  const pq = overview('demo', 'ar').pqAt({})
  const text = textOf(pq).replace(/[⁦⁩]/g, '')
  assert.match(text, /وصل إلى 8 مغذيات/)
  assert.match(text, /انقطاع واحد/)
  assert.match(text, /انخفاضان/)
  assert.match(text, /6 انخفاضات/)
  assert.match(text, /مغذيين/)
  assert.match(pq, /IEEE 519 ينطبق عند UTIL-01/)
  assert.doesNotMatch(text, /undefined|NaN|dc\.pq\./)
})

test('Demo: Alarm Center puts the alarms raised after a trip under it, and lists the others on their own', () => {
  const { window, data, triageAt } = overview('demo')
  assert.ok(!window.EKO_LAYOUTS.nav.modules.some(m => m.id === 'alarm-center'), 'one Alarm Center in the menu')
  const { summary, panel } = triageAt({})
  assert.deepEqual([...panel.matchAll(/class="dcTgCnt" data-k="(\w+)">.*?<b>(\d+)<\/b>/g)].map(m => m[1] + ':' + m[2]),
    ['cActive:22', 'cUnack:18', 'cCrit:1', 'cHigh:17', 'cMed:4'])
  assert.match(panel, /16 alarms in Data Hall 2 East raised after this chiller's trip · 16 not acknowledged in EKO/)
  assert.match(panel, /Show the other 13 · 12 racks in row E and the hall supply air SA-H2E \(\d\d:\d\d\)/)
  const tags = html => [...html.matchAll(/class="dcTgTag"[^>]*>([^<]*)</g)].map(m => m[1])
  assert.deepEqual(tags(panel), ['CH-DC-GF-03', 'RK-DC-H2-E15', 'RK-DC-H2-E14', 'RK-DC-H2-E16',
    'FAN-DC-RF-07', 'CH-DC-GF-05', 'UPS-2B', 'RK-DC-H1-B10', 'RK-DC-H2-B12'])
  assert.match(panel, /Not linked to a trip · 5/)
  assert.match(panel, /31\.1 \/ 27 °C/)
  const listOf = html => html.split('<div class="dcTgFoot">')[0]
  assert.doesNotMatch(listOf(panel), /ACU-DC-GF-01/, 'a shelved alarm is in no list')
  assert.match(summary, /data-k="dcAlHall" data-v="H2E"/)
  const root = data.alarms.find(a => a.asset === 'CH-DC-GF-03')
  assert.equal(tags(triageAt({ dcAlOpen: { [root.id]: true } }).panel).length, 22)
  assert.equal(tags(triageAt({ dcAlView: 'flat' }).panel).length, 22)
  // a filter narrows the list and leaves the counts
  const west = triageAt({ dcAlHall: 'H1W' }).panel
  assert.deepEqual(tags(west), ['RK-DC-H1-B10'])
  assert.match(west, /<b>22<\/b> active/)
  assert.match(triageAt({ dcAlSev: 'critical', dcAlAck: 'un' }).panel, /No alarm matches these filters/)
  assert.match(triageAt({ dcAlArm: root.id }).panel, /Press again to acknowledge 16/)
})

test('Demo: Alarm Center has the info icon beside its title, plain filter words, and a Show all button with the layers icon and a count', () => {
  const { window, data, triageAt } = overview('demo')
  window.EKO_TIP = { info: text => `<i class="ipop" title="${text}"></i>` }
  window.EKO_C.summaryShell = (E, title, inner) => `<div class="ovhead"><span class="ovtitle">${title}</span><button class="ovcollapse"></button></div>${inner}`
  const { summary, panel } = triageAt({})
  assert.match(summary, /<span class="ovtitle">Alarm Center<\/span><i class="ipop"/)
  assert.doesNotMatch(summary.replace(/<span class="ovtitle">[\s\S]*?<\/span><i class="ipop"[^>]*><\/i>/, ''), /class="ipop"/, 'the icon is in the head only')
  assert.match(panel, /class="dcTgAll"[^>]*aria-expanded="false"><span class="dcTgKgi" aria-hidden="true"><svg[\s\S]*?<b class="dcTgKbd">16<\/b><\/span><span class="dcTgKgl">Show all <span aria-hidden="true">▾<\/span><\/span>/)
  assert.match(triageAt({ dcAlOpen: { [data.alarms.find(a => a.asset === 'CH-DC-GF-03').id]: true } }).panel, /Show fewer <span aria-hidden="true">▴/)
})

test('Demo: Alarm Center reports the floods, the alarm health and what is shelved, suppressed and cleared', () => {
  const { window, data, triageAt } = overview('demo')
  window.EKO_TIP = { info: text => `<i title="${text}"></i>` }
  const { summary, panel } = triageAt({})
  const plain = html => html.replace(/<i title="[^"]*"><\/i>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  assert.match(plain(panel), /Alarm flood at \d\d:\d\d: 17 new alarms in 10 min \(flood line 10\) · Quiet now · 22 active alarms shown as 6 problems/)
  assert.match(plain(panel), /Earlier flood at \d\d:\d\d: 20 new alarms in 10 min \(flood line 10\), cleared since/)
  assert.match(panel, /16 of the 17 high were raised after the CH-DC-GF-03 trip · 1 on its own \(FAN-DC-RF-07\)/)
  assert.match(plain(summary), /Last 10 min 0 alarms, flood line 10/)
  assert.match(plain(summary), /17 alarms in the 10 min to \d\d:\d\d · earlier 20 to \d\d:\d\d/)
  assert.match(plain(summary), /Standing CH-DC-GF-05, 11 d, UPS-2B, 31 h/)
  assert.match(plain(summary), /Shelved ACU-DC-GF-01 until/)
  assert.match(plain(panel), /Shelved 1 Suppressed during maintenance 2 Cleared this shift 20 \(\d\d:\d\d utility failure\)/)
  assert.match(panel, /Shelved until [^<]*: replacement filter on order/)
  assert.match(plain(panel), /Shelved \d[^,]*, 8 h started [^·]* · for 5 h/)
  assert.match(panel, /Suppressed during maintenance: 2 \(PDU-H1E-B window \d\d:\d\d to \d\d:\d\d, WO-7299\)/)
  assert.doesNotMatch(panel, /PDU output off/, 'the suppressed records wait for the button')
  const open = triageAt({ dcAlSup: true }).panel
  assert.match(open, /PDU output off[\s\S]*Out of service[\s\S]*for 1 h 30 min/)
  assert.doesNotMatch(open, /Racks on one feed/)
  assert.match(triageAt({ dcAlSup: true, dcAlSupKid: true }).panel, /Racks on one feed \(A only\)[\s\S]*Suppressed by design/)
  assert.match(plain(panel), /Utility failure UTIL-01 \d\d:\d\d:\d\d to \d\d:\d\d:\d\d \(2 min 26 s\)/)
  assert.match(plain(panel), /UPS-2B \d\d:\d\d:\d\d to \d\d:\d\d:\d\d \(30 s\)/)
  assert.match(plain(panel), /ATS-M \(ATS-M inferred from ATS-A and ATS-B\)[^(]*\(12 min 16 s\)/)
  assert.match(plain(panel), /Generator running 12 devices [^(]*\(22 min 18 s\)/)
  assert.match(panel, /data-act="dcPqWhat">Open the ladder/)
  // a press on a row selects its equipment; only then is the row marked and the strip shown over the model
  assert.doesNotMatch(summary, /dcTgStrip/)
  const rootAl = data.alarms.find(a => a.asset === 'CH-DC-GF-03')
  assert.match(panel, new RegExp(`data-act="dcAlSel" data-v="${rootAl.id}"`))
  const marked = new RegExp(`data-v="${rootAl.id}" data-sel="1"`)
  const unlinked = triageAt({ dcAlSel: rootAl.id })
  assert.match(unlinked.panel, marked)
  assert.match(unlinked.summary, /Selected: CH-DC-GF-03 and the 16 alarms after its trip · CH-DC-GF-03: not in the model/)
  // the press itself: a unit that is not in the model is selected without being painted or flown to
  const sets = [], flights = []
  window.EKO = { data, state: {}, set: patch => { sets.push(patch); Object.assign(window.EKO.state, patch) },
    engine: { flyTo: id => flights.push(id) }, back: { save: () => 'view-before', fly: view => flights.push(view) } }
  const press = () => window.EKO_PLUGIN_ACTS.dcAlSel({ dataset: { v: rootAl.id } })
  press()
  assert.equal(window.EKO.state.dcAlSel, rootAl.id)
  assert.equal(window.EKO.state.paint, null)
  press()
  assert.equal(window.EKO.state.dcAlSel, null)
  // a linked unit is painted and flown to, and the second press goes back to the view from before
  window.EKO_BFOCUS = { locatable: () => true }
  flights.length = 0
  press()
  assert.equal(window.EKO.state.paint, 'CH-DC-GF-03')
  press()
  assert.equal(window.EKO.state.paint, null)
  assert.deepEqual(flights, ['CH-DC-GF-03', 'view-before'])
  assert.match(triageAt({ dcAlSel: rootAl.id, paint: rootAl.asset }).panel, marked)
  assert.doesNotMatch(triageAt({ dcAlSel: rootAl.id, paint: null }).summary, /dcTgStrip/, 'Back on the model clears the selection')
  delete window.EKO_BFOCUS
  // the model button works only for equipment linked to the model
  assert.match(panel, /disabled title="No model object">Show in model/)
  window.EKO_BFOCUS = { locatable: () => true }
  assert.match(triageAt({}).panel, new RegExp(`data-act="locate" data-asset="CH-DC-GF-03"`))
})

test('Demo: Investigate opens the warmest rack of a trip, with its alarm, chain, trend and first two steps', () => {
  const { window, data, triageAt } = overview('demo')
  window.EKO_TIP = { info: text => `<i title="${text}"></i>` }
  const plain = html => html.replace(/<i title="[^"]*"><\/i>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  const root = data.alarms.find(a => a.asset === 'CH-DC-GF-03'), rack = data.alarms.find(a => a.asset === 'RK-DC-H2-E15')
  const ups = data.alarms.find(a => a.asset === 'UPS-2B')
  // offered on the trip's group and on a rack's row menu, not for equipment with no rack behind it
  assert.match(triageAt({}).panel, new RegExp(`data-act="dcInvGo" data-v="${rack.id}"[^>]*>Investigate</button><span class="dcTgDim">starts at the warmest: RK-DC-H2-E15`))
  assert.match(triageAt({ dcAlMenu: root.id }).panel, new RegExp(`role="menu"><button[^>]*data-act="dcWhOpen"[\\s\\S]*?</button><button[^>]*data-act="dcInvGo" data-v="${rack.id}"`))
  assert.doesNotMatch(triageAt({ dcAlMenu: ups.id }).panel.split('role="menu">')[1].split('</div>')[0], /dcInvGo/)

  const one = triageAt({ dcInv: rack.id, dcInvStep: 1 })
  assert.equal(one.summary, '', 'the filters fold away')
  const text = plain(one.panel)
  assert.match(text, /Investigation · after the CH-DC-GF-03 trip, /)
  assert.match(text, /RK-DC-H2-E15 P2 · High DCIM Active [^,]+, not acknowledged in EKO/)
  assert.match(text, /Rack inlet above the recommended envelope · row E, Data Hall 2 East · raised /)
  assert.match(text, /31\.1 °C top inlet, limit 27/)
  assert.match(text, /16 alarms after the trip Opened from the CH-DC-GF-03 trip: the warmest of its 16 alarms\./)
  assert.match(text, /Possible chain from the dependency map CH-DC-GF-03 Tripped [\d:]+ SA-H2E 21\.8 \/ 21 °C [\d:]+ Row E 15 racks above 27 °C RK-DC-H2-E15 31\.1 °C /)
  assert.match(text, /Top inlet, last hour DCIM, every 60 s allowable 32 recommended 27 trip [\d:]+ raised /)
  assert.match(text, /Value 31\.1 °C top inlet · recommended up to 27 °C, allowable 32 °C/)
  assert.match(text, /Grouped under CH-DC-GF-03, tripped /)
  assert.match(text, /Acknowledged in EKO Not yet/)
  assert.match(text, /Waits until the alarm is acknowledged in EKO[\s\S]*After the work order/)
  assert.match(one.panel, /On-delay[\s\S]*The chiller trip is a separate alarm from the BMS\./)
  assert.match(one.panel, /data-act="dcInvNext">Next: Locate/)
  assert.doesNotMatch(one.panel, /data-act="dcInvBack"/)
  // the readings end on what the rack reads now, and are above the limit when the alarm is raised
  assert.equal(rack.inletHist.length, 61)
  assert.equal(rack.inletHist[60], 31.1)
  const raisedAt = 60 - Math.round((rack.histEnd - Date.parse(rack.raisedAt)) / 60000)
  assert.ok(rack.inletHist[raisedAt] > 27 && rack.inletHist[raisedAt - 1] > 27 && rack.inletHist[raisedAt - 2] <= 27)

  const two = triageAt({ dcInv: rack.id, dcInvStep: 2, dcInvDone: { [rack.id]: { 1: true } } }).panel
  assert.match(plain(two), /31\.1 °C against 27 °C, top inlet · P2 · DCIM · raised /)
  assert.match(plain(two), /Row E, Data Hall 2 East · 15 racks in this row above 27 °C RK-DC-H2-E15: not in the model/)
  assert.match(two, /data-act="dcInvBack"/)
  assert.match(two, /data-act="dcInvNext">Next: Context/)

  // a press goes in and out; acknowledging takes two presses
  const acked = []
  window.EKO = { data, state: { dcAlSev: 'high' }, set: patch => Object.assign(window.EKO.state, patch), acknowledge: id => acked.push(id) }
  window.setTimeout = () => 0
  window.document = { querySelector: () => null }
  const press = (act, v) => window.EKO_PLUGIN_ACTS[act]({ dataset: { v } })
  press('dcInvGo', ups.id)
  assert.equal(window.EKO.state.dcInv, undefined, 'no rack, no investigation')
  press('dcInvGo', rack.id)
  assert.equal(window.EKO.state.dcInv, rack.id)
  assert.equal(window.EKO.state.paint, null, 'a rack that is not in the model is not painted')
  press('dcInvAck')
  assert.deepEqual(acked, [])
  press('dcInvAck')
  assert.deepEqual(acked, [rack.id])
  press('dcInvNext')
  assert.equal(window.EKO.state.dcInvStep, 2)
  assert.equal(window.EKO.state.dcInvDone[rack.id][1], true)
  press('dcInvNext')
  press('dcInvNext')
  assert.equal(window.EKO.state.dcInvStep, 4)
  press('dcInvNext')
  assert.equal(window.EKO.state.dcInvStep, 4, 'step 5 waits for the acknowledgement')
  press('dcInvEnd')
  assert.equal(window.EKO.state.dcInv, null)
  assert.equal(window.EKO.state.dcAlSev, 'high', 'the list is as it was')

  // a strip alarm has its own value and no trend; with no trip behind it there is no chain
  const strip = data.alarms.find(a => a.asset === 'RK-DC-H1-B10')
  const other = triageAt({ dcInv: strip.id }).panel
  assert.match(plain(other), /78 \/ 60 %/)
  assert.doesNotMatch(other, /Possible chain|Top inlet, last hour|Grouped under/)
})

test('Demo: investigation steps 3 and 4 give the path, the rack evidence and the acknowledgement the work order waits on', () => {
  const { window, data, triageAt } = overview('demo')
  window.EKO_TIP = { info: text => `<i title="${text}"></i>` }
  const plain = html => html.replace(/<i title="[^"]*"><\/i>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  const rack = data.alarms.find(a => a.asset === 'RK-DC-H2-E15'), strip = data.alarms.find(a => a.asset === 'RK-DC-H1-B10')

  const three = triageAt({ dcInv: rack.id, dcInvStep: 3 }).panel
  assert.match(plain(three), /After CH-DC-GF-03 tripped at [\d:]+ · possible chain from the dependency map/)
  assert.match(plain(three), /Path: CH-DC-GF-03 → SA-H2E → Row E → RK-DC-H2-E15 The cooling drawing is not built yet\./)
  assert.match(three, /data-act="dcWhOpen" data-asset="RK-DC-H2-E15"/)
  assert.match(three, /data-act="dcInvNext">Next: Evidence/)

  const four = triageAt({ dcInv: rack.id, dcInvStep: 4 }).panel
  const text = plain(four)
  assert.match(text, /Inlet, top · middle · bottom 31\.1 · 27\.8 · 23\.6 °C Outlet \(rear\) 44\.5 °C Strips A 6\.2 kW · B 6\.2 kW/)
  assert.match(text, /Feed A: PDU-H2E-A online Feed B: PDU-H2E-B online/)
  assert.match(text, /Top inlet 31\.1 °C, above the recommended 27 °C; middle 27\.8 °C; bottom 23\.6 °C; outlet 44\.5 °C\./)
  assert.match(text, /by the warm sensor: U33 to U36 server, U37 to U39 blanking panel, U40 cable manager, U41 switch, U42 patch panel\./)
  assert.match(text, /Load 12\.3 kW: feed A 6\.2 kW, feed B 6\.2 kW\. Warmest 1 of \d+ racks in row E\./)
  assert.match(text, /Site procedure for this alarm [\s\S]*Check the rack's blanking panels/)
  assert.match(text, /WO-4131 Corrective repair Closed repair 33 h 59 min PM-4024 Planned maintenance Closed PM-4023/)
  assert.match(text, /Mean work order duration \(raised to closed\) for this asset, last 90 days: 33 h 59 min \(1 order\)/)
  assert.match(four, /data-act="openAsset" data-asset="RK-DC-H2-E15"[^>]*>Rack details/)
  // the work order waits on the acknowledgement, so that is the one primary button until it is done
  assert.match(four, /class="btnP btnSm" data-act="dcInvAck" aria-pressed="false">Acknowledge in EKO/)
  assert.doesNotMatch(four, /Next: Work order/)
  assert.match(triageAt({ dcInv: rack.id, dcInvStep: 4, dcInvArm: rack.id }).panel, /class="dcInvAsk"[\s\S]*class="dcInvFoot"/)
  rack.ack = true
  assert.match(triageAt({ dcInv: rack.id, dcInvStep: 4 }).panel, /data-act="dcInvNext">Next: Work order/)
  const done = plain(triageAt({ dcInv: rack.id, dcInvStep: 4, dcInvDone: { [rack.id]: { 1: true, 2: true, 3: true } } }).panel)
  assert.match(done, /After CH-DC-GF-03 tripped at /)

  // the shared rack card reads the date text our records carry as a time
  rack.ack = false
  const alarmUi = { module: { exports: {} } }
  vm.runInNewContext(fs.readFileSync(root + 'static/dashboard/js/ui/alarm-ui.js', 'utf8'), alarmUi)
  const line = alarmUi.module.exports.stateLine(rack, { now: Date.parse(rack.raisedAt) + 27 * 60000, lang: 'en' })
  assert.match(line, /^Active 27 min · not acknowledged in EKO/)

  // a strip alarm: its own strips and procedure, and no trip behind it
  const other = plain(triageAt({ dcInv: strip.id, dcInvStep: 4 }).panel)
  assert.match(other, /Strips A 1\.6 kW · B 5\.8 kW/)
  assert.match(other, /within the recommended 27 °C/)
  assert.match(other, /Load 7\.4 kW/)
  assert.match(other, /on the lighter strip/)
  const none = plain(triageAt({ dcInv: strip.id, dcInvStep: 3 }).panel)
  assert.match(none, /No upstream trip is recorded for this alarm/)
  assert.doesNotMatch(none, /Path:/)
})

test('Demo: the work order request waits for the acknowledgement, and the demo close brings the rack back to normal', () => {
  const { window, data, triageAt } = overview('demo')
  window.EKO_TIP = { info: text => `<i title="${text}"></i>` }
  const plain = html => html.replace(/<i title="[^"]*"><\/i>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  const rack = data.alarms.find(a => a.asset === 'RK-DC-H2-E15')
  const asset = data.assets.find(a => a.id === rack.asset), hall = data.dataCentre.halls.find(h => h.id === 'H2E')
  const timers = []
  window.setTimeout = (fn, ms) => { timers.push([fn, ms]); return 0 }
  window.document = { querySelector: () => null }
  window.EKO = { data, lang: 'en', state: {}, nowMs: () => Math.floor(Date.now() / 60000) * 60000, t: key => window.EKO_I18N.en[key] ?? key,
    set: patch => Object.assign(window.EKO.state, patch), acknowledge: () => { rack.ack = { at: Date.now(), who: 'FM' } } }
  const press = (act, v) => window.EKO_PLUGIN_ACTS[act]({ dataset: { v } })
  const panel = () => triageAt(window.EKO.state).panel

  press('dcInvGo', rack.id)
  assert.match(plain(panel()), /Work order Waits until the alarm is acknowledged in EKO 6 Track and close After the work order/)
  press('dcInvStep', '5')
  assert.equal(window.EKO.state.dcInvStep, 1, 'locked')
  assert.match(plain(triageAt({ dcInv: rack.id, dcInvStep: 6 }).panel), /Grouped under/, 'a locked step falls back to the one it waits on')

  press('dcInvStep', '4')
  press('dcInvAck'); press('dcInvAck')
  press('dcInvNext')
  assert.equal(window.EKO.state.dcInvStep, 5)
  let text = plain(panel())
  assert.match(text, /EKO sends a request to CAFM and writes nothing to the plant\./)
  assert.match(text, /Asset RK-DC-H2-E15 Row E, Data Hall 2 East Alarm Rack inlet above the recommended envelope, since [\d:]+ Priority P2 · High Readings at [\d:]+ Top 31\.1 °C, middle 27\.8 °C, bottom 23\.6 °C, outlet 44\.5 °C; strips A 6\.2 kW, B 6\.2 kW/)
  assert.match(text, /CFD scenario None opened Note for the technician \(optional\)/)
  assert.match(panel(), /data-act="dcInvWo" aria-pressed="false">Submit request/)

  // one press only asks
  press('dcInvWo')
  assert.equal(rack.dcWo, undefined)
  assert.match(plain(panel()), /Submit this request to CAFM\? RK-DC-H2-E15: Rack inlet above the recommended envelope Priority: P2 · High Press again to send it Cancel/)
  press('dcInvWo')
  assert.equal(rack.dcWo.id, 'WO-7312')
  assert.equal(rack.wo.id + ' ' + rack.wo.status, 'WO-7312 req')
  assert.equal(asset.workOrders[0].status, 'Requested', 'the rack card lists it')
  assert.equal(asset.workOrders[0].statusText, 'Requested')
  text = plain(panel())
  assert.match(text, /submitted [\d:]+/)
  assert.match(text, /WO-7312 · P2 · due in 24 h · request for CAFM \(simulated in this demo\) WO-7312: Requested/)
  assert.doesNotMatch(panel(), /<textarea/)
  assert.match(panel(), /data-act="dcInvNext">Next: Track and close/)

  press('dcInvNext')
  text = plain(panel())
  assert.match(text, /WO-7312 in CAFM last read [\d:]+, every 15 min Requested by EKO, from this investigation [\d:]+ Accepted by the maintenance planner, in CAFM In progress/)
  assert.match(text, /Play the close \(demo\) Open in CAFM CAFM owns the order/)
  assert.match(text, /Still active · clears when the rack sensor reads below 27 °C/)
  assert.doesNotMatch(panel().split('<footer')[1], /btnP/, 'step 6 has no primary in the footer')

  timers.length = 0
  press('dcInvPlay')
  assert.match(plain(panel()), /Demo playback [\s\S]*Playing step 1 of 7/)
  while (timers.length) { const [fn, ms] = timers.shift(); if (ms === 1600) fn() }
  assert.equal(rack.dcWo.fin, true)
  assert.equal(rack.wo.status, 'done')
  assert.ok(rack.normal, 'the alarm is back to normal')
  assert.equal(asset.st, 'ok')
  assert.equal(hall.inletC + ' ' + hall.racksAbove, '30.9 14', 'the hall follows its racks')
  text = plain(panel())
  assert.match(text, /RK-DC-H2-E15 P2 · High DCIM Cleared [\d:]+/)
  assert.match(text, /31\.1 °C top inlet, limit 27 .*raised [\d:]+ to cleared 15 alarms after the trip/)
  assert.match(text, /Back to normal [\d:]+ ✓ Closed [\d:]+/)
  assert.match(text, /Checked the rack front and refitted the blanking panels/)
  assert.match(text, /Repair time for WO-7312: 46 min\. Mean work order duration [\s\S]*\(2 closed\)/)
  assert.match(text, /Cleared [\d:]+ by the rack sensor Top inlet, last 3 hours/)
  assert.doesNotMatch(panel(), /data-act="dcInvPlay"/)

  press('dcInvEnd')
  assert.doesNotMatch(triageAt(window.EKO.state).panel, /data-al="dc-RK-DC-H2-E15"/, 'the cleared alarm has left the list')
})

test('Demo: the mouse wheel zooms the Power chain drawing, and the page scrolls again at the end of the range', () => {
  const listeners = {}
  const { window } = overview('demo', 'en', { querySelector: () => null, addEventListener: (type, fn, opt) => (listeners[type] ||= []).push({ fn, opt }) })
  assert.ok(listeners.wheel.every(l => l.opt.passive === false), 'a passive listener could not stop the page scrolling')
  window.EKO = { state: {}, set: patch => Object.assign(window.EKO.state, patch) }
  const draw = { querySelector: () => ({}), getBoundingClientRect: () => ({ left: 100 }), scrollLeft: 0, scrollWidth: 1000 }
  const over = { closest: sel => (/dcPcCard \.dcDraw/.test(sel) ? draw : null) }
  const wheel = (deltaY, target = over) => { const ev = { target, deltaY, deltaMode: 0, clientX: 300, prevented: false, preventDefault() { this.prevented = true } }; listeners.wheel.forEach(l => l.fn(ev)); return ev }
  assert.ok(wheel(-100).prevented); assert.ok(window.EKO.state.dcZoom > 1, 'up zooms in')
  const inZoom = window.EKO.state.dcZoom
  assert.ok(wheel(100).prevented); assert.ok(window.EKO.state.dcZoom < inZoom, 'down zooms out')
  assert.ok(!wheel(-100, { closest: () => null }).prevented, 'away from the drawing the page scrolls as usual')
  window.EKO.state.dcZoom = 3
  assert.ok(!wheel(-100).prevented, 'at the largest zoom the wheel is left to the page')
  window.EKO.state.dcZoom = 0.5
  assert.ok(!wheel(100).prevented, 'at the smallest zoom too')
})

test('Demo: the Power chain surfaces are the demo\'s: a pale page, a grey drawing card, white boxes in it', () => {
  const css = fs.readFileSync(root + 'static/dashboard/modules/datacentre/module.css', 'utf8')
  assert.match(css, /\[data-theme="light"\] \.pwarea\.dcPower\{ background:#F4F6F9 \}/)
  assert.match(css, /\.pwarea\.dcPower \.dcPcCard\{ background:var\(--s1\) \}/)
  assert.match(css, /\.pwarea\.dcPower \.dcNode rect:first-child[^{]*\{ fill:var\(--s2\) \}/)
  assert.match(css, /\.pwarea\.dcPower \.dcBanner\{ background:var\(--s2\) \}/)
})

test('Demo: ending an investigation asks once while a note is typed and not sent', () => {
  const listeners = {}
  const { window, data, triageAt } = overview('demo', 'en', { querySelector: () => null, addEventListener: (type, fn) => (listeners[type] ||= []).push(fn) })
  const rack = data.alarms.find(a => a.asset === 'RK-DC-H2-E15')
  rack.ack = { at: Date.now(), who: 'FM' }
  window.setTimeout = () => 0
  window.EKO = { data, state: { dcInv: rack.id, dcInvStep: 5 }, set: patch => Object.assign(window.EKO.state, patch) }
  const press = act => window.EKO_PLUGIN_ACTS[act]({ dataset: {} })
  listeners.input.forEach(fn => fn({ target: { classList: { contains: c => c === 'dcInvNote' }, dataset: { al: rack.id }, value: 'Bring a panel' } }))
  assert.match(triageAt(window.EKO.state).panel, /<textarea[^>]*>Bring a panel<\/textarea>/, 'what was typed survives a redraw')
  press('dcInvEnd')
  assert.equal(window.EKO.state.dcInv, rack.id, 'the first press asks')
  assert.match(triageAt(window.EKO.state).panel, /The note for the technician is not sent\. Press again/)
  press('dcInvDisarm')
  assert.doesNotMatch(triageAt(window.EKO.state).panel, /Press again/)
  press('dcInvEnd'); press('dcInvEnd')
  assert.equal(window.EKO.state.dcInv, null)
  assert.doesNotMatch(triageAt({ dcInv: rack.id, dcInvStep: 5 }).panel, /Bring a panel/, 'a discarded note is gone')
})

/* enough of a page for the What happened panel: the elements it adds, by their class */
function panelPage() {
  const els = {}, listeners = {}
  const document = {
    els, listeners,
    getElementById: () => null,
    querySelector: sel => els[sel.slice(1)] || null,
    querySelectorAll: () => [],
    addEventListener: (type, fn) => (listeners[type] ||= []).push(fn),
    createElement: () => ({ style: {}, dataset: {}, innerHTML: '', setAttribute() {}, querySelector: () => null, contains: () => false,
      remove() { delete els[this.className] } }),
  }
  return document
}
function happened(lang = 'en') {
  const document = panelPage()
  const view = overview('demo', lang, document)
  const { window, data } = view
  window.DASHBOARD_ROOT = { appendChild: el => { document.els[el.className] = el } }
  window.EKO = { data, lang, state: { pageId: 'dc-triage' }, nowMs: () => Math.floor(Date.now() / 60000) * 60000,
    t: key => window.EKO_I18N[lang][key] ?? key,
    set: patch => { Object.assign(window.EKO.state, patch); window.EKO_PLUGIN_AFTER(window.EKO) },
    go: page => { window.EKO.set({ pageId: page, assetSel: null }) } }
  const press = (act, dataset = {}) => window.EKO_PLUGIN_ACTS[act]({ dataset })
  const html = () => document.els.dcWh?.innerHTML || ''
  const text = () => html().replace(/<\/?bdi[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/[\u2066\u2069]/g, '').replace(/\s+/g, ' ')
  return { ...view, document, press, html, text }
}

test('Demo: What happened around a rack lists its path in time order, with the rest folded', () => {
  const { window, data, document, press, html, text } = happened()
  // the running dashboard replaces a record's time text with a hidden number
  const chiller = data.alarms.find(a => a.asset === 'CH-DC-GF-03')
  chiller.ack = Object.defineProperty({ who: chiller.ack.who }, 'atMs', { value: Date.parse(chiller.ack.at) })
  press('dcWhOpen', { asset: 'RK-DC-H2-E15' })
  assert.match(text(), /Question as understood: Events around RK-DC-H2-E15/)
  assert.match(text(), /CH-DC-GF-03 tripped [\d:]+ \(acknowledged [\d:]+, WO-7310 opened [\d:]+\); 15 racks in row E of Data Hall 2 East crossed 27 °C from [\d:]+ to [\d:]+; rack alarms [\d:]+ to [\d:]+; supply air alarm SA-H2E [\d:]+\./)
  assert.match(text(), /Chiller tripped [\d:]+ First rack above 27 °C [\d:]+ Racks above 27 °C 15/)
  assert.match(text(), /6 events from [\d:]+ to [\d:]+ in BMS, CMMS, DCIM · 1 bracket · 1 possible chain/)
  assert.match(text(), /Alarm raised: Chiller tripped CH-DC-GF-03 BMS · alarm, 2 s [\d:]+ Acknowledged by the shift engineer CH-DC-GF-03 BMS · server, 1 s · person [\d:]+ Work order WO-7310 opened CH-DC-GF-03 CMMS · entered, 5 min · person/)
  assert.match(text(), /Inlet above 27 °C \(27\.1 °C\) RK-DC-H2-E15 DCIM · minute history [\d:]+ Alarm raised: Rack inlet above the recommended envelope RK-DC-H2-E15 DCIM · read, 60 s/)
  assert.match(text(), /\d+ other events in this window, not on this asset's path/)
  assert.doesNotMatch(text(), /RK-DC-H2-E14/, 'the other racks stay folded')
  assert.match(html(), /role="tab" aria-selected="false" data-act="dcWhTab" data-v="ch">Possible chain/)

  press('dcWhFold', { v: 'off' })
  assert.match(text(), /RK-DC-H2-E14/)
  press('dcWhFold', { v: 'stand' })
  assert.match(text(), /UPS-2B: 4 of 5 strings since [\s\S]*not on this path/)
  assert.match(text(), /WO-7288 open on CH-DC-GF-05 since [\s\S]*person/)

  // the window moves 5 minutes at each end, and Default puts it back
  const windowOf = () => text().match(/Window (\S+) to (\S+)/).slice(1)
  const first = windowOf()
  press('dcWhWin', { v: '1' })
  assert.notDeepEqual(windowOf(), first)
  assert.match(html(), /data-act="dcWhWin" data-v="0"/)
  press('dcWhWin', { v: '0' })
  assert.deepEqual(windowOf(), first)
  press('dcWhWin', { v: '-1' })
  // a trip on a five minute mark is the new start of the window, so nothing is left outside it
  if (chiller.ack.atMs && Date.parse(chiller.raisedAt) % 300000) assert.match(text(), /anchor, before the narrowed window/)

  // a row opens its equipment card, and Back to answer returns
  const row = html().match(/data-act="dcWhRow" data-v="([^"]+)" data-asset="CH-DC-GF-03"/)[1]
  press('dcWhRow', { v: row, asset: 'CH-DC-GF-03' })
  assert.equal(document.els.dcWh, undefined)
  assert.equal(window.EKO.state.assetSel, 'CH-DC-GF-03')
  assert.match(document.els.dcWhRet.innerHTML, /Back to answer/)
  press('dcWhBack')
  assert.equal(window.EKO.state.assetSel, null)
  assert.match(html(), new RegExp(`data-id="${row}" data-mark="1"`))
  assert.equal(document.els.dcWhRet, undefined)

  // Escape closes it, and so does another page
  document.listeners.keydown.forEach(fn => fn({ key: 'Escape', preventDefault() {}, stopPropagation() {} }))
  assert.equal(document.els.dcWh, undefined)
  press('dcWhOpen', { asset: 'RK-DC-H2-E15' })
  window.EKO.set({ pageId: 'dc-thermal' })
  assert.equal(document.els.dcWh, undefined)
})

test('Demo: What happened around the power event gives its sequence, and leaves it to the ladder beside it', () => {
  const { window, press, html, text } = happened()
  press('dcWhOpen')
  assert.match(text(), /Utility lost [\d:]+ for 2 min 26 s; UPS on battery 30 s; generators carried the load [\d:]+ to [\d:]+; retransfer [\d:]+, generators stopped [\d:]+\./)
  assert.match(text(), /Utility lost 2 min 26 s On battery 30 s On generators 12 min 16 s/)
  assert.match(text(), /= same second \(1 s device clocks\)/)
  assert.match(text(), /Utility supply lost \(undervoltage\) UTIL-01 EPMS · device, 1 s · \+ alarm/)


  if (/data-v="all"/.test(html())) press('dcWhFold', { v: 'all' })
  assert.match(text(), /Generators stopped after cool down GEN-DC-GF-01\+11/)
  press('dcWhClose')

  window.EKO.state.pageId = 'dc-power'
  window.EKO.state.dcPcTab = 'events'
  press('dcWhOpen', { from: 'events' })
  assert.match(text(), /The events are the table on the left; rows in this answer are marked\./)
  assert.doesNotMatch(html(), /data-act="dcWhRow"|>Timeline</)
})

test('Demo: What happened for a unit with one alarm, and in Arabic', () => {
  const fan = happened()
  fan.press('dcWhOpen', { asset: 'FAN-DC-RF-07' })
  assert.match(fan.text(), /3 events from [\d:]+ to [\d:]+ in BMS, CMMS; the earliest recorded is Alarm raised: Roof fan stopped, FAN-DC-RF-07 at [\d:]+\./)
  assert.match(fan.text(), /Events in the window 3 Possible chains 0 Standing items \d+/)
  assert.match(fan.text(), /no chain found/)
  fan.press('dcWhOpen', { asset: 'CH-DC-GF-05' })
  assert.match(fan.text(), /CH-DC-GF-05: alarm standing since [\s\S]*, acknowledged [\s\S]*; no new events today on its path\./)

  const ar = happened('ar')
  ar.press('dcWhOpen', { asset: 'RK-DC-H2-E15' })
  assert.match(ar.text(), /ماذا حدث/)
  assert.match(ar.text(), /الخط الزمني/)
  assert.doesNotMatch(ar.text(), /dc\.wh\.|Alarm raised|Window/)
})

test('Demo: Generators gives the four figures, the twelve sets, the outage run and the monthly tests', () => {
  const { gensAt, data, powerAt, window } = overview('demo')
  const tips = {}
  window.EKO_TIP = { info: (words, key) => { tips[key] = words; return '' } }
  const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  const all = gensAt({})
  for (const words of ['12 of 12 generators standing by; first set dry 19.3 h', '12 / 12', 'N+2, not out of service: 10 carry the design load (6,200 kW, assumed), 2 spare',
    'GEN-DC-GF-08 first; tanks and load assumed', 'in 6 h', '319', 'All 12 generators', 'Monthly tests', 'Standing by']) assert.ok(text(all).includes(words), words)
  assert.match(tips['dc-gn-dry'], /about 11 h at the design load, set by set \(after 3 sets run dry, 9 remain, below N = 10\)/)
  assert.match(tips['dc-gn-dry'], /19,882 litres in the 12 base tanks/)
  assert.match(tips['dc-gn-dry'], /All 12 base tanks together hold 21 h/)
  assert.equal((all.match(/class="dcGnSet"/g) || []).length, 12)
  assert.match(text(all), /GEN-DC-GF-01 Standing by 88% · 1,769 L 22\.8 h 269\.4 h \d\d:\d\d · 44% · 16 L \d+ \w+ · 38 min · 33% \d+ \w+ 164 days ago/)
  assert.deepEqual([...all.matchAll(/class="dcGnSet" data-ok="0"[\s\S]*?dir="ltr">([^<]+)</g)].map(m => m[1]), ['GF-09'])
  assert.doesNotMatch(all, /role="menu"/, 'no menu until its button is pressed')
  assert.doesNotMatch(all, /dc\.gen\./, 'no word is missing')

  const menu = /<div class="dcGnPop"[\s\S]*?<\/div>/.exec(gensAt({ dcGnMenu: 'row:GEN-DC-GF-01' }))[0]
  assert.match(menu, /data-act="openAsset" data-asset="GEN-DC-GF-01"/)
  assert.match(text(menu), /Details Open in schematic What if GEN-DC-GF-01 is lost \(Power chain\)/)
  assert.ok(data.assets.some(a => a.id === 'GEN-DC-GF-01'))

  const run = gensAt({ dcGnTab: 'run' })
  assert.match(text(run), /All 12 sets shared the load equally: 44% each \(287 kW\) while they carried it, 12 min 16 s; 22 min run with the cool-down; about 16 L each, 190 L in all \(modelled\)/)
  assert.match(text(run), /Show the 12 sets Open the \d\d:\d\d sequence in Power events/)
  assert.match(run, /data-act="dcPqWhat"/)
  assert.doesNotMatch(run, /<table/)
  assert.match(text(gensAt({ dcGnTab: 'run', dcGnSets: true })), /Load, % of 650 kW continuous Minutes run Litres GEN-DC-GF-01 44 22 16/)

  const tests = gensAt({ dcGnTab: 'tests' })
  assert.match(text(tests), /GEN-DC-GF-09 · 1\.6 h below 30 percent load in 90 days · load bank run suggested/)
  assert.equal((tests.match(/>Pass</g) || []).length, 11)
  assert.match(text(tests), /GEN-DC-GF-09 \d+ \w+ 24 38 Review/)

  gensAt({ dcGnTab: 'run' })
  assert.match(tips['dc-gn-run'], /12 sets ran \d\d:\d\d to \d\d:\d\d \(22 min\); 44% of the 650 kW continuous rating a set \(287 kW, shared equally\); fuel used 190 L at 0\.27 L per kWh; run hours up 0\.4 h/)
  assert.match(tips['dc-gn-run'], /GEN-DC-GF-09 ran this event at 44% [\s\S]*monthly tests ran at 24%/)
  assert.deepEqual(Object.keys(tips).sort(), ['dc-gn-all', 'dc-gn-av', 'dc-gn-bank', 'dc-gn-dry', 'dc-gn-lead', 'dc-gn-low', 'dc-gn-next', 'dc-gn-run', 'dc-gn-tests'])
  assert.doesNotMatch(Object.values(tips).join(' '), /dc\.gen\.|\{\w+\}|undefined|NaN/)

  // the generator's card on the Power chain leads here
  assert.match(powerAt({ dcNd: 'GEN-DC-GF-04' }), /data-act="goSub" data-mod="datacentre" data-sub="gens" data-page="dc-gens">Generators</)

  const ar = overview('demo', 'ar')
  for (const tab of ['all', 'run', 'tests']) {
    const html = ar.gensAt({ dcGnTab: tab, dcGnSets: true, dcGnMenu: 'card:GEN-DC-GF-02' })
    assert.match(html, /مولد/)
    assert.doesNotMatch(html, /dc\.gen\./, 'no word is missing')
  }
})

test('Demo: the Schematic lists the alarms, one line a row of racks, and draws the site in three views', () => {
  const { schemAt, data, window } = overview('demo')
  const text = html => html.replace(/<[^>]+>/g, ' ').replace(/[\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim()
  const all = schemAt({})
  const list = /<aside class="dcScSide">[\s\S]*?<\/aside>/.exec(all)[0]
  assert.match(text(list), /Show assumed links Active alarms · 22 /)
  const lines = [...list.matchAll(/data-v="([^"]+)" aria-pressed="false" aria-label="([^"]+)"/g)].map(m => [m[1], m[2].replace(/, [^,]*\d\d:\d\d.*$/, '')])
  assert.deepEqual(lines.map(l => l[0]), ['CH-DC-GF-03', 'FAN-DC-RF-07', 'row:H2E-E', 'SA-H2E', 'CH-DC-GF-05', 'UPS-2B', 'row:H1W-B', 'row:H2W-B', 'PDU-H1E-B'])
  assert.equal(lines[0][1], 'Critical: CH-DC-GF-03, Tripped')
  assert.equal(lines[2][1], 'High: Row E, Data Hall 2 East, 15 racks above 27 °C')
  assert.match(list, /<b>Row E, H2E<\/b><span>15 racks<\/span>/)
  assert.match(list, /<b class="dcMono" dir="ltr">PDU-H1E-B<\/b><span>WO-7299<\/span>/)

  for (const words of ['Roof fans (duty assumed: hall ventilation) 19 of 20 running', 'FAN-DC-RF-07 · Stopped', 'Chilled water loop CHW-HDR',
    'Row E max 31.1 °C 15 racks above 27 °C', 'Supply air above limit', 'Strip at 78 %', 'No data since', 'PDU-H1E-B WO-7299', '805 kW · 27 min', '4 of 5 strings',
    '3,454 of 6,500 kW', 'Generators 12 of 12', 'CH-DC-GF-02 Standby', 'CH-DC-GF-03 Tripped', 'CH-DC-GF-01 48 % · 6.9 °C', 'Approach 13.1 K',
    'Main switchboard (simplified, assumed)', '8 racks · RK-AI-01 to RK-AI-08']) assert.ok(text(all).includes(words), words)
  assert.doesNotMatch(all, /dc\.sc\.|undefined|NaN/, 'no word or figure is missing')

  // a mark names something the site knows
  const zones = ['roof', 'er1', 'er2', 'msb', 'yard', 'mech'].concat(data.dataCentre.halls.map(h => 'h:' + h.id)).map(z => 'z:' + z)
  const known = new Set(data.assets.map(a => a.id).concat(zones, ['aipod', 'CHW-LOOP', 'MECH', 'GEN'], data.dataCentre.halls.map(h => 'hall:' + h.id), Object.values(data.dataCentre.schematic.supply), data.dataCentre.depends.cooling.chillers))
  const marks = [...all.matchAll(/class="dcScHit" data-act="dcScSel" data-v="([^"]+)"/g)].map(m => m[1])
  for (const id of marks) assert.ok(known.has(id) || /^row:H[12][WE]-[A-F]$/.test(id), id)
  assert.deepEqual(zones.filter(z => !marks.includes(z)), [], 'every zone title can be pressed')
  assert.equal(marks.filter(id => id.startsWith('row:')).length, 12)
  assert.equal(marks.filter(id => id.startsWith('PDU-')).length, 8)
  assert.match(schemAt({ dcScSel: 'UPS-2B' }), /data-v="UPS-2B" tabindex="0" role="button" aria-label="UPS-2B" data-sel="1"/)

  const power = schemAt({ dcScView: 'power' })
  assert.match(text(power), /Rows A, B, C · 515 kW/)
  assert.match(text(power), /Rows D, E, F · 748 kW/)
  assert.doesNotMatch(power, /data-sys="c[sr]"|CH-DC-GF-01<|Roof fans/)
  const cool = schemAt({ dcScView: 'cool' })
  assert.match(text(cool), /ATS-M/)
  assert.doesNotMatch(text(cool), /PDU-H1W-A|UPS-1A|Generator bus/)
  assert.match(cool, /data-sys="cs"/)

  // the legend and the assumed links follow their switches
  assert.match(schemAt({ dcScLeg: true }), /class="dcScLeg"[\s\S]*Chilled water supply[\s\S]*Off now/)
  assert.doesNotMatch(schemAt({ dcScLeg: false }), /class="dcScLeg"/)
  assert.doesNotMatch(schemAt({ dcScLeg: true, dcScView: 'power' }), /Chilled water supply</)
  assert.match(schemAt({ dcScAss: false }), /data-noass="1"/)
  assert.doesNotMatch(all, /data-noass/)

  // a press chooses and a second one keeps it, a view without the mark lets it go, and Reset view puts everything back
  window.EKO = { state: {}, data, set: patch => Object.assign(window.EKO.state, patch) }
  const press = (act, dataset = {}) => window.EKO_PLUGIN_ACTS[act]({ dataset })
  press('dcScSel', { v: 'UPS-2B' })
  assert.equal(window.EKO.state.dcScSel, 'UPS-2B')
  assert.equal(window.EKO.state.dcScSel, 'UPS-2B')
  press('dcScView', { v: 'cool' })
  assert.equal(window.EKO.state.dcScSel, null, 'the cooling view draws no UPS')
  press('dcScSel', { v: 'UPS-2B' })
  assert.deepEqual([window.EKO.state.dcScView, window.EKO.state.dcScSel], ['all', 'UPS-2B'], 'a line the view does not draw opens All')
  press('dcScSel', { v: '' })
  assert.equal(window.EKO.state.dcScSel, null, 'the close button')
  press('dcScSel', { v: 'row:H2E-E' }); press('dcScView', { v: 'cool' })
  assert.equal(window.EKO.state.dcScSel, 'row:H2E-E', 'a view that draws the mark keeps it')
  press('dcScView', { v: 'cool' }); press('dcScSel', { v: 'SA-H2E' }); press('dcScReset')
  assert.deepEqual([window.EKO.state.dcScView, window.EKO.state.dcScSel], ['all', null])
  press('dcScAss')
  assert.equal(window.EKO.state.dcScAss, false)

  const ar = overview('demo', 'ar')
  for (const dcScView of ['all', 'power', 'cool']) {
    const html = ar.schemAt({ dcScView, dcScLeg: true })
    assert.match(html, /المخطط/)
    assert.doesNotMatch(html, /dc\.sc\.|undefined|NaN/, 'no word is missing')
  }
})

test('Demo: the Schematic panel says what the chosen item is, what it depends on and what it feeds', () => {
  const { schemAt, data, window } = overview('demo')
  const tips = {}
  window.EKO_TIP = { info: (words, key) => { tips[key] = [].concat(words).join(' / '); return '' } }
  const panel = (dcScSel, more = {}) => /<aside class="dcScPanel"[\s\S]*?<\/aside>/.exec(schemAt({ dcScSel, ...more }))[0]
  const text = html => html.replace(/<[^>]+>/g, ' ').replace(/[\u2066-\u2069]/g, '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim()
  const says = (id, ...words) => { const got = text(panel(id)); for (const line of words) assert.ok(got.includes(line), id + ': ' + line + ' in ' + got) }

  assert.match(panel(null), /data-empty="1"[\s\S]*Select equipment to see what it depends on and what it feeds\./)
  says('CH-DC-GF-03', 'CH-DC-GF-03 Air cooled chiller · Ground floor', 'Critical Tripped · since', 'Load 0 %', 'No flow (isolation valve closed, assumed)',
    'Trace what depends on it', 'Depends on · 1 Mechanical board Normal', 'Feeds · 1 Chilled water loop assumed Normal This chiller supplies nothing now: tripped', 'What happened')
  assert.match(tips['dc-sc-pi-CH-DC-GF-03'], /Source: BMS[\s\S]*Critical: [\s\S]*raised [\s\S]*acknowledged [\s\S]*feeds nothing now: tripped at[\s\S]*Data Hall 1 West, Data Hall 1 East and Data Hall 2 West on the same loop/)
  says('CH-DC-GF-05', 'Condenser approach 13.1 K', 'Limit 15 K', 'Load 48 %')
  says('CH-DC-GF-02', 'Standby', 'Chilled water leaving 7.1 °C', 'Condenser approach 9.2 K')
  says('UPS-2B', 'Electrical room, Data Hall 2', 'Medium 4 of 5 strings · since', 'Mode Double conversion', 'Load 31 % (672 kW / 2,200 kW)', 'Input / output 708 kW / 672 kW',
    'Battery strings 4 of 5', 'Autonomy 25 min', 'at design load 4 strings give 8.4 min, below the 10 min minimum', 'Depends on · 1 ATS-B On utility', 'Feeds · 2 PDU-H2W-B On PDU-H2E-B On')
  assert.doesNotMatch(panel('UPS-1A'), /design load/)
  says('PDU-H1E-B', 'PDU, feed B', 'Planned', 'Load 0 % (0 kW)', 'Feeds · 1 Data Hall 1 East assumed Feed A alone (window) Off in the planned window')
  assert.match(tips['dc-sc-pi-PDU-H1E-B'], /planned window[\s\S]*WO-7299/)
  says('ATS-A', 'On utility', 'Position Utility', 'Last transfer to the generators', 'Depends on · 2 UTIL-01 Normal Generator bus Standby', 'Feeds · 2 UPS-1A Online UPS-2A Online')
  says('ATS-M', 'Transfer switch, mechanical board', 'Load 906 kW', 'UTIL-01 assumed', 'Feeds · 1 Mechanical board assumed')
  says('UTIL-01', 'Last utility loss', 'Depends on · 0 Nothing in the dependency map', 'Feeds · 3 ATS-A On utility ATS-B On utility ATS-M assumed On utility')
  says('GEN', 'Generator bus, 12 sets in parallel', 'Redundancy N+2', 'First set dry in 19.3 h · GEN-DC-GF-08', 'Units · 12', 'Depends on · 12 Generators 12 of 12 · Standby')
  assert.equal((panel('GEN', { dcScSets: true }).match(/data-v="GEN-DC-GF-01"/g) || []).length, 2, 'the folded sets open under Depends on')
  says('GEN-DC-GF-04', 'Standby generator · Ground floor', 'Fuel level 80 %', 'Run hours 251.4 h', 'Last monthly test 29 d ago', 'Load in the last run 44 % (287 kW)', 'Feeds · 1 Generator bus')
  says('MECH', 'Load 906 kW', 'Feeds · 6 CH-DC-GF-01 Running CH-DC-GF-02 Standby CH-DC-GF-03 Critical')
  says('CHW-LOOP', 'Chillers running 4 of 6', 'Redundancy N+1', 'Depends on · 6', 'Feeds · 4 Data Hall 1 West')
  says('SA-H2E', 'Supply air above limit · since', 'Supply air 21.8 °C', 'Limit 21 °C', 'Depends on · 1 Chilled water loop assumed')
  says('row:H2E-E', 'Row E, Data Hall 2 East 30 racks', 'High 15 racks above 27 °C · since', 'Worst inlet 31.1 °C', 'Depends on · 3 PDU-H2E-A assumed On', 'Open rack')
  assert.doesNotMatch(panel('row:H1E-D'), /dcScRack/, 'a row with no alarm has no rack to open')
  says('hall:H2E', 'Data hall', '1 rack above 27 °C · since', '+1 more', 'IT load 748 kW / 1,000 kW', 'Racks in use 85 of 90', 'Feeds · 3 Row D, Data Hall 2 East')
  says('hall:H1E', 'Feed A alone (window)', 'Racks in use 70 of 90')
  says('FAN-DC-RF-07', 'Roof fan · Roof', 'High Stopped · since', 'Not in the dependency map: no trace')
  says('FAN-DC-RF-01', 'Running')

  // a zone lists its equipment, what is not normal first
  const listed = z => [...panel(z).matchAll(/class="dcScIt" data-act="dcScSel" data-v="([^"]+)"/g)].map(m => m[1])
  assert.deepEqual(listed('z:mech'), ['CH-DC-GF-03', 'CH-DC-GF-05', 'MECH', 'CH-DC-GF-01', 'CH-DC-GF-02', 'CH-DC-GF-04', 'CH-DC-GF-06'])
  assert.deepEqual(listed('z:er1'), ['PDU-H1E-B', 'UPS-1A', 'UPS-1B', 'PDU-H1W-A', 'PDU-H1W-B', 'PDU-H1E-A'])
  assert.deepEqual(listed('z:h:H2E'), ['SA-H2E', 'row:H2E-E', 'row:H2E-D', 'row:H2E-F'])
  assert.deepEqual(listed('z:msb'), ['ATS-A', 'ATS-M', 'ATS-B'])
  assert.equal(listed('z:yard').length, 13)
  assert.equal(listed('z:roof')[0], 'FAN-DC-RF-07')
  says('z:roof', 'Roof · 20 assets')
  says('aipod', 'Liquid cooled row (illustrative)', 'CDU-AI-01 duty', 'Secondary supply / return 42 / 52 °C', 'Flow 1,224 L/min', 'Approach 4 K', 'Leak state, CDU-AI-02 No leak')

  // every line of every panel can be chosen in its turn, and no word or figure is missing
  const ids = [...schemAt({}).matchAll(/class="dcScHit" data-act="dcScSel" data-v="([^"]+)"/g)].map(m => m[1])
  const seen = new Set()
  while (ids.length) {
    const id = ids.pop()
    if (seen.has(id)) continue
    seen.add(id)
    const html = panel(id)
    assert.doesNotMatch(html + Object.values(tips).join(' '), /dc\.sc\.|undefined|NaN|\[object/, id)
    assert.doesNotMatch(html, /data-empty/, id + ' has a panel')
    for (const m of html.matchAll(/data-act="dcScSel" data-v="([^"]+)"/g)) ids.push(m[1])
  }
  assert.equal(seen.size, 88, 'every row, unit and zone is reached from the drawing')

  const ar = overview('demo', 'ar')
  for (const dcScSel of seen) assert.doesNotMatch(ar.schemAt({ dcScSel }), /dc\.sc\.|undefined|NaN/, dcScSel)

  // Open rack goes to the rack's row in Thermal with its card open
  const went = []
  window.EKO = { state: {}, data: { ...data }, nowMs: () => Date.now(), set: patch => Object.assign(window.EKO.state, patch), go: (...to) => went.push(to) }
  const rack = /data-act="dcScRack" data-v="([^"]+)"/.exec(panel('row:H2E-E'))[1]
  window.EKO.data = data
  window.EKO_PLUGIN_ACTS.dcScRack({ dataset: { v: rack } })
  assert.deepEqual(went, [['dc-thermal', 'datacentre', 'thermal']])
  assert.deepEqual([window.EKO.state.dcHall, window.EKO.state.dcRow, window.EKO.state.dcRack], ['H2E', 'E', rack])
  assert.ok(data.assets.some(a => a.id === rack))
})

test('Demo: the Schematic traces what depends on an item and what it depends on, with what to check', () => {
  const { schemAt, powerAt, gensAt, data, window } = overview('demo')
  const tips = {}
  window.EKO_TIP = { info: (words, key) => { tips[key] = [].concat(words).join(' / '); return '' } }
  const text = html => html.replace(/<[^>]+>/g, ' ').replace(/[\u2066-\u2069]/g, '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim()
  const panel = (dcScSel, dcScTr) => /<aside class="dcScPanel"[\s\S]*?<\/aside>/.exec(schemAt({ dcScSel, dcScTr }))[0]
  const banner = (dcScSel, dcScTr) => text(/<div class="dcScBan"[\s\S]*?<\/div>/.exec(schemAt({ dcScSel, dcScTr }))[0])
  const E = { data, lang: 'en', state: {}, nowMs: () => Date.now(), t: key => window.EKO_I18N.en[key] ?? key }
  const SC = window.EKO_DC_SC
  const F = () => SC.facts(E)

  // the systems walked, the marks reached, the assumed links and the links off now: the reference demo's own figures
  const figures = (id, dir) => { const T = SC.trace(F(), id, dir); return [T.systems.join('+'), T.items.length, T.assumed, T.off] }
  const expect = [
    ['CH-DC-GF-01', ['cool', 9, 5, 0], ['power', 16, 3, 0]],
    ['CH-DC-GF-03', ['cool', 9, 5, 1], ['power', 16, 3, 0]],
    ['UPS-1A', ['power', 4, 2, 0], ['power', 15, 0, 0]],
    ['UPS-2B', ['power', 4, 2, 0], ['power', 15, 0, 0]],
    ['PDU-H1E-B', ['power', 1, 1, 1], ['power', 16, 0, 0]],
    ['PDU-H2E-A', ['power', 1, 1, 0], ['power', 16, 0, 0]],
    ['ATS-A', ['power', 10, 4, 0], ['power', 14, 0, 0]],
    ['ATS-B', ['power', 10, 4, 1], ['power', 14, 0, 0]],
    ['ATS-M', ['power', 7, 1, 0], ['power', 14, 2, 0]],
    ['UTIL-01', ['power', 26, 6, 0], ['', 0, 0, 0]],
    ['GEN', ['power', 26, 6, 0], ['power', 12, 0, 0]],
    ['GEN-DC-GF-04', ['power', 27, 6, 0], ['', 0, 0, 0]],
    ['CHW-LOOP', ['cool', 8, 4, 0], ['cool', 6, 6, 1]],
    ['MECH', ['power', 6, 0, 0], ['power', 15, 3, 0]],
    ['row:H2E-E', ['', 0, 0, 0], ['power+cool', 28, 9, 1]],
    ['row:H1W-B', ['', 0, 0, 0], ['power+cool', 28, 9, 1]],
    ['hall:H1E', ['power+cool', 1, 0, 0], ['power+cool', 28, 9, 2]],
    ['hall:H2E', ['power+cool', 1, 0, 0], ['power+cool', 28, 9, 1]],
    ['SA-H2E', ['cool', 0, 0, 0], ['cool', 8, 7, 1]],
  ]
  for (const [id, down, up] of expect) {
    assert.deepEqual(figures(id, 'down'), down, id + ' down')
    assert.deepEqual(figures(id, 'up'), up, id + ' up')
  }
  for (const id of ['FAN-DC-RF-07', 'aipod', 'z:mech']) assert.equal(SC.trace(F(), id, 'down'), null, id + ' is not in the map')

  // what to check is the same whichever way the trace runs: upstream first, then downstream, by system
  const check = id => Array.from(SC.checks(F(), id), g => g.dir + ' ' + g.sys + ': ' + Array.from(g.list, q => q.key).sort().join(' '))
  assert.deepEqual(check('CH-DC-GF-03'), ['down cool: SA-H2E row:H2E-E'])
  assert.deepEqual(check('UPS-1A'), ['down power: row:H1W-B'])
  assert.deepEqual(check('UPS-2B'), [])
  assert.deepEqual(check('UTIL-01'), ['down power: UPS-2B row:H1W-B'])
  assert.deepEqual(check('CHW-LOOP'), ['up cool: CH-DC-GF-03 CH-DC-GF-05', 'down cool: SA-H2E row:H2E-E'])
  assert.deepEqual(check('row:H2E-E'), ['up power: UPS-2B', 'up cool: CH-DC-GF-03 CH-DC-GF-05 SA-H2E'])
  assert.deepEqual(check('hall:H2E'), ['up power: UPS-2B', 'up cool: CH-DC-GF-03 CH-DC-GF-05'])
  assert.deepEqual(check('SA-H2E'), ['up cool: CH-DC-GF-03 CH-DC-GF-05', 'down cool: row:H2E-E'])

  assert.equal(banner('CH-DC-GF-03', 'down'), 'CH-DC-GF-03: what depends on it , cooling, 9 items, 5 assumed, 1 off now Clear trace')
  assert.equal(banner('row:H2E-E', 'up'), 'Row E, Hall 2 East: what it depends on , power and cooling, 28 items, 9 assumed, 1 off now Clear trace')
  assert.equal(banner('PDU-H1E-B', 'down'), 'PDU-H1E-B: what depends on it , power, 1 item, 1 assumed, 1 off now Clear trace')
  assert.doesNotMatch(schemAt({ dcScSel: 'UPS-2B' }), /class="dcScBan"|data-tr=|data-dim/)

  const trip = text(panel('CH-DC-GF-03', 'down'))
  assert.match(trip, /Data Hall 1 West, Data Hall 1 East and Data Hall 2 West on the same loop \(assumed\) show no inlet crossing since .* What to check Downstream in alarm, cooling:/)
  assert.doesNotMatch(tips['dc-sc-pi-CH-DC-GF-03'], /same loop/, 'under a trace the loop note is on the panel, not in the popover')
  assert.match(tips['dc-sc-pi-CH-DC-GF-03'], /The trace shows what it serves when running\./)
  assert.match(panel('CH-DC-GF-03', 'down'), /data-v="down" aria-pressed="true"[\s\S]*data-v="up" aria-pressed="false"/)
  assert.match(text(panel('row:H2E-E', 'up')), /What to check Possible chain A sequence from the dependency map and the event times, not a finding of cause\. Upstream, power: Medium UPS-2B Upstream, cooling: Critical CH-DC-GF-03/)
  assert.match(text(panel('UPS-2B', 'down')), /Nothing upstream or downstream is in alarm now\./)
  assert.doesNotMatch(panel('UPS-2B'), /What to check|dcScChk/)

  // the drawing lights the path and dims the rest
  const marks = (html, attr) => [...html.matchAll(new RegExp(`class="dcScHit" data-act="dcScSel" data-v="([^"]+)"[^>]*? ${attr}="1"`, 'g'))].map(m => m[1])
  const drawn = schemAt({ dcScSel: 'UPS-2B', dcScTr: 'down' })
  assert.match(drawn, /<svg class="dcScSvg"[^>]* data-tr="down"/)
  assert.deepEqual(marks(drawn, 'data-on').sort(), ['PDU-H2E-B', 'PDU-H2W-B', 'UPS-2B', 'hall:H2E', 'hall:H2W', 'row:H2E-D', 'row:H2E-E', 'row:H2E-F', 'row:H2W-A', 'row:H2W-B', 'row:H2W-C'])
  assert.ok(marks(drawn, 'data-dim').includes('UPS-1A') && marks(drawn, 'data-dim').includes('CH-DC-GF-01'))
  assert.ok((drawn.match(/class="dcScLn"[^>]* data-on="1"/g) || []).length >= 4, 'the lines on the path are lit')
  assert.doesNotMatch(drawn, /data-sys="c[sr]"[^>]* data-on="1"/, 'a power trace lights no water')
  assert.doesNotMatch(drawn, /data-sys="air"/)
  const cooled = schemAt({ dcScSel: 'CH-DC-GF-03', dcScTr: 'down', dcScLeg: true })
  assert.match(cooled, /data-sys="air"[^>]* data-on="1"/)
  assert.match(cooled, /class="dcScLeg"[\s\S]*Air/)
  assert.match(schemAt({ dcScView: 'cool', dcScSel: 'row:H2E-E' }), /data-sys="air"/)
  assert.doesNotMatch(schemAt({ dcScView: 'cool' }), /data-sys="air"/)
  assert.match(schemAt({ dcScSel: 'GEN-DC-GF-04' }), /data-v="GEN" tabindex="0" role="button" aria-label="[^"]+" data-sel="1"/, 'a set is shown by the generator box')
  for (const dcScView of ['power', 'cool', 'all']) {
    for (const [id] of expect) {
      for (const dcScTr of ['down', 'up']) assert.doesNotMatch(schemAt({ dcScView, dcScSel: id, dcScTr, dcScLeg: true }), /dc\.sc\.|undefined|NaN|\[object/, [dcScView, id, dcScTr].join(' '))
    }
  }

  // the presses: on and off, the side of the drawing, and what ends a trace
  window.EKO = { state: {}, data, set: patch => Object.assign(window.EKO.state, patch), nowMs: () => Date.now() }
  const press = (act, v) => window.EKO_PLUGIN_ACTS[act]({ dataset: v == null ? {} : { v } })
  const now = () => [window.EKO.state.dcScView || 'all', window.EKO.state.dcScSel ?? null, window.EKO.state.dcScTr ?? null]
  press('dcScSel', 'CH-DC-GF-03'); press('dcScView', 'cool'); press('dcScTr', 'down')
  assert.deepEqual(now(), ['cool', 'CH-DC-GF-03', 'down'])
  press('dcScTr', 'down')
  assert.deepEqual(now(), ['cool', 'CH-DC-GF-03', null], 'a second press ends it')
  press('dcScTr', 'up')
  assert.deepEqual(now(), ['all', 'CH-DC-GF-03', 'up'], 'a path that leaves the side opens All')
  press('dcScSel', 'UPS-2B')
  assert.deepEqual(now(), ['all', 'UPS-2B', 'up'], 'the trace follows the choice')
  press('dcScSel', 'FAN-DC-RF-07')
  assert.deepEqual(now(), ['all', 'FAN-DC-RF-07', null])
  press('dcScSel', 'CH-DC-GF-03'); press('dcScTr', 'down'); press('dcScView', 'power')
  assert.deepEqual(now(), ['power', null, null], 'a side that cannot draw it lets it go')
  press('dcScSel', 'CH-DC-GF-03'); press('dcScTr', 'down'); press('dcScView', 'all')
  assert.deepEqual(now(), ['all', 'CH-DC-GF-03', null], 'All ends a trace')
  press('dcScTr', 'down'); press('dcScFit')
  assert.deepEqual(now(), ['all', 'CH-DC-GF-03', null], 'Fit ends a trace')
  press('dcScTr', 'down'); press('dcScTr', '')
  assert.deepEqual(now(), ['all', 'CH-DC-GF-03', null], 'Clear trace')
  press('dcScTr', 'down'); press('dcScSel', '')
  assert.deepEqual(now(), ['all', null, null])
  press('dcScSel', 'UPS-2B'); press('dcScTr', 'up'); press('dcScReset')
  assert.deepEqual(now(), ['all', null, null])

  // Open in schematic: from the Power chain card and the generator menu, onto the item's own side, with the way back
  assert.match(powerAt({ dcNd: 'UPS-2B' }), /data-act="dcScOpen" data-v="UPS-2B">Open in schematic/)
  assert.match(gensAt({ dcGnMenu: /data-act="dcGnMenu" data-v="([^"]+)"/.exec(gensAt({}))[1] }), /data-act="dcScOpen" data-v="GEN-DC-GF-\d\d">Open in schematic/)
  const went = []
  window.EKO.go = (...to) => went.push(to)
  Object.assign(window.EKO.state, { pageId: 'dc-power', module: 'datacentre', sub: 'power' })
  for (const [id, view] of [['UPS-2B', 'power'], ['CH-DC-GF-03', 'cool'], ['ATS-M', 'all'], ['GEN-DC-GF-04', 'power']]) {
    Object.assign(window.EKO.state, { pageId: 'dc-power', dcScTr: 'up' })
    press('dcScOpen', id)
    assert.deepEqual(now(), [view, id, null], id)
    assert.deepEqual(went.at(-1), ['dc-schem', 'datacentre', 'schem'])
  }
  assert.match(text(schemAt({ ...window.EKO.state })), /^Back to dc\.nav\.power|Back to Power chain/)
  press('dcScBack')
  assert.deepEqual(went.at(-1), ['dc-power', 'datacentre', 'power'])
  assert.equal(window.EKO.state.dcScFrom, null)
  assert.doesNotMatch(schemAt({}), /dcScBack/)

  const ar = overview('demo', 'ar')
  const arabic = ar.schemAt({ dcScSel: 'row:H2E-E', dcScTr: 'up' })
  assert.match(arabic, /ما يعتمد عليه هذا[\s\S]*ما يجب فحصه[\s\S]*سلسلة محتملة/)
  assert.doesNotMatch(arabic, /dc\.sc\.|undefined|NaN/)
})

test('Live: nothing from the demo or another site is shown', () => {
  const { window, data, summary, panel, power, thermal, pqAt, triageAt, gensAt, schemAt } = overview('live')
  assert.match(schemAt({}), /Not configured/)
  assert.doesNotMatch(schemAt({}), /<svg|UTIL|CH-DC/)
  assert.match(gensAt({}), /Not configured/)
  assert.doesNotMatch(gensAt({}), /GEN-|UTIL/)
  assert.ok(window.EKO_LAYOUTS.nav.modules.some(m => m.id === 'alarm-center'), 'the standalone Alarm Center stays in Live')
  assert.match(triageAt({}).panel, /Not configured/)
  assert.doesNotMatch(triageAt({}).panel, /DC-GF|Data Hall/)
  assert.match(pqAt({}), /Not configured/)
  assert.doesNotMatch(pqAt({}), /UTIL|UPS-|ITIC/)
  assert.match(thermal({}), /Not configured/)
  assert.doesNotMatch(thermal({}), /Data Hall|RK-DC/)
  assert.match(power, /Not configured/)
  assert.doesNotMatch(power, /UTIL|UPS-|Data Hall/)
  assert.equal(data.dataCentre, undefined)
  assert.match(summary, /Not configured/)
  assert.match(panel, /Not configured/)
  assert.doesNotMatch(panel, /No equipment out of its normal state/, 'no FIN alarm list has been read')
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
  for (const script of ['module.js', 'schematic.js', 'schematic-panel.js', 'schematic-trace.js', 'capacity.js', 'capacity-plan.js']) {
    assert.doesNotMatch(fs.readFileSync(folder + script, 'utf8'), /DC-GF|Data Hall \d|UPS-2B|2\.38/, 'sample names stay in demo-data.js: ' + script)
  }
})

test('Demo: the Possible chain tab sets the dependency map against the event times, and names no cause', () => {
  const { press, html, text } = happened()
  press('dcWhOpen', { asset: 'RK-DC-H2-E15' })
  press('dcWhTab', { v: 'ch' })
  assert.match(text(), /A sequence from the dependency map and the event times, not a finding of cause\./)
  assert.match(text(), /CH-DC-GF-03: Alarm raised: Chiller tripped at [\d:]+, earliest recorded/)
  assert.match(text(), /Evidence level: timing agrees, links assumed no link has events at both ends \(3 of 3 with no event at one end\)/)
  assert.match(text(), /End to end: CH-DC-GF-03 tripped [\d:]+ to RK-DC-H2-E15 Inlet above 27 °C [\d:]+, 10 min apart, ordered \(uncertainty 1 min 2 s\)/)
  assert.match(text(), /followed by [\d:]+ to [\d:]+ Inlet above 27 °C RK-DC-H2-E09 … RK-DC-H2-E23 \(15\)/)
  assert.match(text(), /Data Hall 1 West, 1 East and 2 West, on the same loop \(assumed\), show no inlet crossing/)
  assert.match(text(), /CH-DC-GF-03 is upstream of Chilled water loop, Data Hall 2 East Would not hold if: an event in Data Hall 2 East before/)
  assert.match(text(), /Timing per link 2 of 3 links assumed/)
  press('dcWhFold', { v: 'links0' })
  assert.match(text(), /CH-DC-GF-03 > Chilled water loop \(node and link assumed\): no event at this end \(downstream\)/)

  // an evidence line goes to its row in the timeline, opening the fold it sits in
  assert.match(html(), /data-act="dcWhFind" data-v="r-dc-SA-H2E"/)
  press('dcWhFind', { v: 'x-dc-RK-DC-H2-E15' })
  assert.match(html(), /aria-selected="true" data-act="dcWhTab" data-v="tl"/)
  assert.match(html(), /data-id="x-dc-RK-DC-H2-E15" data-mark="1"/)

  // the utility's loss: seven links, each judged on its own two ends
  press('dcWhOpen', { asset: 'UPS-2B' })
  press('dcWhTab', { v: 'ch' })
  assert.match(text(), /UTIL-01: Utility supply lost \(undervoltage\) at [\d:]+, earliest recorded Evidence level: timing and declared links agree/)
  assert.match(text(), /ordered on 2 of 7 links, 4 in the same second \(1 s device clocks\), 1 with no event at one end/)
  assert.match(text(), /response, [\d:]+ to [\d:]+: Generator bus ready [\d:]+, Generators stopped after cool down [\d:]+/)
  assert.match(text(), /Would not hold if: an event on ATS-A, ATS-B before [\d:]+ in the device logs \(ATS-M has no record of its own: inferred from ATS-A and ATS-B\)/)

  press('dcWhOpen', { asset: 'FAN-DC-RF-07' })
  press('dcWhTab', { v: 'ch' })
  assert.match(text(), /No chain: no upstream change on this path inside the window\./)
  press('dcWhOpen', { asset: 'CH-DC-GF-05' })
  press('dcWhTab', { v: 'ch' })
  assert.match(text(), /No chain inside this window: CH-DC-GF-03 tripped at [\d:]+, before it/)
  press('dcWhOpen', { asset: 'RK-DC-H2-B12' })
  press('dcWhTab', { v: 'ch' })
  assert.match(text(), /No chain: DCIM RK-DC-H2-B12 is stale in this window/)
})

test('Demo: the Not known tab opens its groups, and Same path states what is reduced now', () => {
  const { press, html, text } = happened()
  press('dcWhOpen', { asset: 'RK-DC-H2-E15' })
  press('dcWhTab', { v: 'un' })
  assert.match(text(), /Not connected 5 Assumed links 5 Timing 10 The plant response not in the records 3 Clocks 1 Past states 1/)
  assert.doesNotMatch(text(), /access control/, 'the groups start closed')
  for (const g of ['conn', 'assumed', 'plant']) press('dcWhFold', { v: 'g_' + g })
  assert.match(text(), /Not connected on this site: access control, the fire panel, CCTV, the IT systems/)
  assert.match(text(), /Assumed links on this path: CH-DC-GF-03 > Chilled water loop, Chilled water loop > Data Hall 2 East/)
  assert.match(text(), /Map dated \d+ \w+ \(37 days before the clock\), not checked on site; 21 of 55 links assumed/)
  assert.match(text(), /hold the plant at N\+1 \(4 running: CH-DC-GF-01, CH-DC-GF-04, CH-DC-GF-05, CH-DC-GF-06; 1 on standby: CH-DC-GF-02\)/)
  assert.doesNotMatch(text(), /CSV export\./, 'the export is not built, so the panel does not point to it')

  press('dcWhTab', { v: 'sp' })
  assert.match(text(), /Reduced redundancy and open work on this path, state at [\d:]+, not a forecast/)
  assert.match(text(), /Chillers: 5 of 6 available, N\+1 at [\d:]+; CH-DC-GF-03: tripped since [\d:]+/)
  assert.match(text(), /UPS-2B: 4 of 5 battery strings, 25 min autonomy at the present load; WO-7276 open \(UPS-2B\)/)
  assert.match(text(), /Data Hall 2 East: on both feeds, no cooling headroom while its thermal alarm stands \(a rule, not a measured figure\), 16 alarms/)
  assert.doesNotMatch(text(), /Data Hall 1 West/)

  press('dcWhOpen', { asset: 'FAN-DC-RF-07' })
  press('dcWhTab', { v: 'sp' })
  assert.match(text(), /Nothing recorded on this path at [\d:]+; sources checked: BMS, EPMS, DCIM, CMMS\./)

  // a question about a time speaks of the whole site
  press('dcWhOpen', {})
  press('dcWhTab', { v: 'sp' })
  assert.match(text(), /Reduced redundancy and open work on site/)
  assert.match(text(), /PDU-H1E-B in its window until [\d:]+ \(WO-7299\)/)
  assert.match(text(), /Data Hall 1 East: on the A feed alone/)

  const ar = happened('ar')
  ar.press('dcWhOpen', { asset: 'RK-DC-H2-E15' })
  for (const [tab, words] of [['ch', /ليس استنتاجًا لسبب/], ['un', /غير متصل 5/], ['sp', /المبردات: 5 من 6 متاحة/]]) {
    ar.press('dcWhTab', { v: tab })
    assert.match(ar.text(), words)
    assert.doesNotMatch(ar.html(), /dc\.wh\./, 'no word is missing')
  }
})

test('Demo: Capacity gives the headline, four figures, the stranded table, the bars and the detail', () => {
  const { capAt, data, window } = overview('demo')
  const all = capAt({}), text = textOf(all)
  assert.match(text, /^Data Hall 2 East: cooling held at 0 headroom while its thermal alarm stands \(rule\); power 80% in 57 to 110 days Add a data hall/)
  assert.match(all, /^<div class="pwarea dcPower dcCp" data-pg="dc-capacity"><button type="button" class="dcAction" data-sev="high" data-act="openAsset" data-asset="SA-H2E"/)
  assert.match(text, /Site IT load 2\.38 MW plan limit 3\.2 MW · design 4\.0 MW Most loaded hall 75% Data Hall 2 East Days to 80 percent power 75 days range 57 to 110 days Stranded capacity 1,234 kW all halls, the rule of the table below/)
  // the tile and the table are one sum, and the table is the rule: the smallest of power, cooling (0 in thermal alarm) and the free positions
  assert.match(text, /Data Hall 1 West 328 Space bound 485 514 157 Data Hall 1 East 311 Space bound 464 493 153 Data Hall 2 West 343 Space bound 423 450 80 Data Hall 2 East 252 Cooling bound · 0 available while in thermal alarm 252 0 44/)
  const rows = [...all.matchAll(/<th scope="row"><button[^>]*>[^<]*<\/button><\/th><td class="dcCpN"><b>([\d,]+)<\/b>/g)].map(m => +m[1].replace(',', ''))
  assert.equal(rows.length, 4)
  assert.equal(rows.reduce((a, b) => a + b, 0), 1234)
  assert.match(text, /Data Hall 1 East A feed only Power 536 \/ 1,000 kW Cooling 557 \/ 1,050 kW Space binds first 70 \/ 90 positions/)
  assert.match(text, /Data Hall 2 East Power 748 \/ 1,000 kW Cooling binds first 778 \/ 1,050 kW 0 available while in thermal alarm Space 85 \/ 90 positions/)
  assert.equal((all.match(/class="dcCpBind"/g) || []).length, 4, 'one bar a hall binds first')
  assert.match(all, /<span class="dcCpBar" data-bind="1"><i style="inline-size:76\.\d+%"><\/i><b style="inset-inline-start:80%"><\/b><\/span>/)
  // the days follow the 7 day peak at 12% a year, the range at 16 and 8
  assert.match(text, /Data Hall 1 West 515 \/ 1,000 \(52%\) 536 \/ 1,050 \(51%\) 69 \/ 90 \(77%\) 485 · 514 485 design 328 of space 973 to 1,875/)
  assert.match(text, /Data Hall 2 West 577 \/ 1,000 \(58%\) 600 \/ 1,050 \(57%\) 79 \/ 90 \(88%\) 423 · 450 423 design 343 of space 696 to 1,343/)
  assert.match(text, /Data Hall 2 East 748 \/ 1,000 \(75%\) 778 \/ 1,050 \(74%\) 85 \/ 90 \(94%\) 252 · 0 available while in thermal alarm, a rule, not a measured figure \(778 of 1,050 kW installed\) 252 design 252 of cooling 57 to 110/)
  // both tabs are pressable, the first is on
  assert.match(all, /role="tab" aria-selected="true" data-act="dcCpTab" data-v="hall"[^>]*>Power, cooling and space per hall<\/button>\s*<button type="button" class="pftab" role="tab" aria-selected="false" data-act="dcCpTab" data-v="wi"/)
  // the hall's name opens Thermal at that hall
  window.EKO = { state: {}, data, go: (...a) => { window.EKO.went = a }, set: patch => Object.assign(window.EKO.state, patch), nowMs: () => Date.now() }
  window.EKO_PLUGIN_ACTS.dcCpHall({ dataset: { v: 'H2W' } })
  assert.deepEqual([window.EKO.state.dcHall, ...window.EKO.went], ['H2W', 'dc-thermal', 'datacentre', 'thermal'])
  // with the alarm gone the cooling comes back and space binds in the hall
  const calm = overview('demo')
  calm.data.alarms.forEach(a => { if (a.asset === 'SA-H2E') a.normal = true })
  const after = textOf(calm.capAt({}))
  assert.match(after, /^Data Hall 2 East: space binds; power 80% in 57 to 110 days/)
  assert.match(after, /Data Hall 2 East 208 Space bound 252 272 44/)
  assert.doesNotMatch(after, /0 available while in thermal alarm/)
})

test('Demo: Capacity keeps the tiles, the tabs and the section buttons still, and only the cards below them move', () => {
  const { capAt } = overview('demo')
  const html = capAt({})
  assert.match(html, /<div class="pftabs dcTabs"[\s\S]*?<\/div><div class="dcCpBody scrollY" data-tab="hall"><div class="dcCpSecs"/, 'the buttons open the scrolling body')
  assert.equal((html.match(/class="dcCpBody/g) || []).length, 1)
  const body = html.slice(html.indexOf('class="dcCpBody'))
  assert.equal((body.match(/data-sec="\d"/g) || []).length, 4, 'the four cards are inside it')
  assert.doesNotMatch(html.slice(0, html.indexOf('class="dcCpBody')), /class="dcCpCard|data-sec=/, 'no card above it')
  const wi = capAt({ dcCpTab: 'wi' })
  assert.match(wi, /class="dcCpBody scrollY" data-tab="wi"/)
  assert.doesNotMatch(wi, /dcCpSecs/)
})

test('Demo: Capacity in Arabic has every word and no raw keys', () => {
  const { capAt, window } = overview('demo', 'ar')
  assert.deepEqual(Object.keys(window.EKO_I18N.en), Object.keys(window.EKO_I18N.ar))
  const html = capAt({})
  assert.doesNotMatch(html, /dc\.cp\.|undefined|NaN|\[object/)
  assert.match(textOf(html), /السعة العالقة/)
})

test('Demo: Capacity draws the plan, the peak chart and the large plan with its cards', () => {
  const { capAt, data, window } = overview('demo')
  const small = capAt({}), text = textOf(small)
  // the plan: four halls of 90 positions, each pressable, the alarms with a place on it, the legend
  assert.equal((small.match(/class="dcCpRk"/g) || []).length, 360)
  assert.equal((small.match(/data-act="dcCpPlanHall"/g) || []).length, 4)
  assert.equal((small.match(/class="dcCpMk"/g) || []).length, 21, 'the alarms of racks, the hall, chillers and the UPS room')
  assert.equal((small.match(/data-b="high"/g) || []).length, 15 + 1, 'the 15 racks above 27 °C, and the legend')
  assert.match(text, /Plan ▴ Electrical 1 Electrical 2 .* Hall 1 Hall 2 West .* 18 to 27 °C above 27 °C above 32 °C stale Dot: alarm, colour by priority/)
  assert.doesNotMatch(small, /data-free="1"/, 'free positions are outlined on the large plan only')
  assert.doesNotMatch(small, /class="dcCpMax"/)
  // the peak chart: 30 days back to 120 ahead, each hall's line, and the day the plan limit is reached
  assert.match(text, /Peak power against design, 30 days back, and days to 80 percent .*40% 60% 80% .*-30 days Today \+30 days \+60 days \+90 days \+120 days/)
  assert.equal((small.match(/class="dcCpTl"/g) || []).length, 4)
  assert.match(text, /Data Hall 2 East: 80 percent in 57 to 110 days Data Hall 2 East Data Hall 2 West Data Hall 1 East Data Hall 1 West -30 days .* Daily peak \(rack strips\) At the assumed growth, 12% a year \(8 to 16%\), projection/)
  assert.match(small, /<circle class="dcCpD80"/)
  assert.match(text, /Stranded capacity Power, cooling and space per hall Peak power against design Detail per hall/)
  // a hall pressed on the plan is chosen and its bars marked; pressed again, let go
  window.EKO = { state: {}, data, go: () => {}, set: patch => Object.assign(window.EKO.state, patch), nowMs: () => Date.now() }
  const press = (act, v) => window.EKO_PLUGIN_ACTS[act]({ dataset: v == null ? {} : { v } })
  press('dcCpPlanHall', 'H2W')
  assert.equal(window.EKO.state.dcCpSelHall, 'H2W')
  const chosen = capAt({ dcCpSelHall: 'H2W' })
  assert.match(chosen, /class="dcCpHr" data-sel="1"/)
  assert.equal((chosen.match(/class="dcCpHallBars" data-sel="1"/g) || []).length, 1)
  press('dcCpPlanHall', 'H2W')
  assert.equal(window.EKO.state.dcCpSelHall, null)
  // the plan folds
  assert.doesNotMatch(capAt({ dcCpPlanOff: true }), /class="dcCpPlanSvg"/)
  // the large plan: free positions outlined and each rack pressable
  const big = capAt({ dcCpMax: true }), bigText = textOf(/<div class="dcCpMax"[\s\S]*$/.exec(big)[0])
  assert.match(bigText, /^Site plan: power, cooling and space Press a hall to select it/)
  assert.match(bigText, /free position Dot: alarm, colour by priority Press a rack or a hall on the plan\.$/)
  assert.equal((big.match(/data-act="dcCpRack"/g) || []).length, 360)
  assert.equal((big.match(/class="dcCpRk" data-b="\w+" data-free="1"/g) || []).length, 21 + 20 + 11 + 5, 'the free positions of the four halls')
  const hall = textOf(/<aside class="dcCpMaxC"[\s\S]*?<\/aside>/.exec(capAt({ dcCpMax: true, dcCpSelHall: 'H2E' }))[0])
  assert.match(hall, /^Data Hall 2 East Power 748 \/ 1,000 kW Cooling 778 \/ 1,050 kW Space 85 of 90 positions in use Its bars are marked/)
  const rack = textOf(/<aside class="dcCpMaxC"[\s\S]*?<\/aside>/.exec(capAt({ dcCpMax: true, dcCpRack: 'RK-DC-H2-E15' }))[0])
  assert.match(rack, /^RK-DC-H2-E15 Data Hall 2 East, row E Position in use Power 13\.0 kW, strip rated 22\.2 kW Cooling share 13\.5 kW of the hall's 778 kW cooling load \(1\.7%\) Basis: .* 1\.04 Inlet 31\.1 °C Open in Thermal$/)
  const free = /class="dcCpRk" data-b="\w+" data-free="1" data-lit="1"/
  const spot = big.match(/class="dcCpRk" data-b="\w+" data-free="1" x="([\d.]+)" y="([\d.]+)"/)
  assert.ok(spot)
  const freeId = /data-act="dcCpRack" data-v="([^"]+)" x="([\d.]+)" y="([\d.]+)"/g
  const ids = [...big.matchAll(freeId)].filter(m => Math.abs(+m[2] + 0.5 - +spot[1]) < 0.01 && Math.abs(+m[3] + 0.4 - +spot[2]) < 0.01).map(m => m[1])
  assert.equal(ids.length, 1)
  assert.match(textOf(/<aside class="dcCpMaxC"[\s\S]*?<\/aside>/.exec(capAt({ dcCpMax: true, dcCpRack: ids[0] }))[0]), /Free position Takes about 7\.\d kW at the hall's present density/)
  // opening and closing the large plan, and leaving a rack's card
  press('dcCpMax')
  assert.equal(window.EKO.state.dcCpMax, true)
  press('dcCpRack', 'RK-DC-H2-E15')
  assert.equal(window.EKO.state.dcCpRack, 'RK-DC-H2-E15')
  press('dcCpMaxX')
  assert.deepEqual([window.EKO.state.dcCpMax, window.EKO.state.dcCpRack], [false, null])
})

test('Demo: Capacity What if answers from the hall, the racks and the kW, and marks the free positions used', () => {
  const { capAt } = overview('demo')
  const wi = st => textOf(/<div class="alcard dcCard dcCpCard dcCpWi"[\s\S]*$/.exec(capAt({ dcCpTab: 'wi', dcCpWi: st }))[0])
  // default: the tightest hall, 5 racks at 8 kW, cooling binds because the hall is in thermal alarm
  const d = wi({})
  assert.match(d, /Cooling binds first: 820 kW against 778 kW usable while in thermal alarm \(1,050 kW installed\)/)
  assert.match(d, /5 racks at 8 kW: 40 kW more IT in Data Hall 2 East/)
  assert.match(d, /Over the cooling available by 42 kW/)
  assert.match(d, /Space 85 › 90 \/ 90 positions/)
  // a quiet hall: space binds first, still within the limit
  assert.match(wi({ hall: 'H1W' }), /Space binds first and is still within the limit: 74 of 90 positions after the change/)
  // too many dense racks: power binds, and the racks do not fit
  const big = wi({ hall: 'H1W', kw: 20, n: 30 })
  assert.match(big, /Power binds first: 1,115 of 1,000 kW after the change/)
  assert.match(big, /Only 21 free positions in Data Hall 1 West: 30 racks do not fit/)
  assert.match(big, /Over the design power by 115 kW|Over the hall's design power by 115 kW/)
  // a rack bigger than a strip
  assert.match(wi({ hall: 'H2W', kw: 45, n: 5 }), /A 45 kW rack is more than one strip carries \(22\.2 kVA\)/)
  // the plan marks the positions
  const html = capAt({ dcCpTab: 'wi' })
  assert.equal((html.match(/<rect class="dcCpRk"[^>]*data-wi="1"/g) || []).length, 5)
  assert.match(html, /data-act="dcCpWi"/)
})

test('Demo: the What if controls change the scenario and stay inside their limits', () => {
  const { window, data, capAt } = overview('demo')
  window.EKO = { state: {}, data, go: (...a) => { window.EKO.went = a }, set: patch => Object.assign(window.EKO.state, patch), nowMs: () => Date.now() }
  const A = window.EKO_PLUGIN_ACTS, S = () => window.EKO.state.dcCpWi
  A.dcCpTab({ dataset: { v: 'wi' } })
  assert.equal(window.EKO.state.dcCpTab, 'wi')
  A.dcCpWi({ dataset: { k: 'hall', v: 'H1E' } })
  assert.equal(S().hall, 'H1E')
  A.dcCpWi({ dataset: { k: 'n', d: '5' } }); assert.equal(S().n, 10)
  A.dcCpWi({ dataset: { k: 'kw', d: '-1' } }); assert.equal(S().kw, 7)
  A.dcCpWi({ dataset: { k: 'kw', set: '20' } }); assert.equal(S().kw, 20)
  for (let i = 0; i < 30; i++) A.dcCpWi({ dataset: { k: 'n', d: '5' } })
  assert.equal(S().n, 90, 'racks stop at 90')
  for (let i = 0; i < 30; i++) A.dcCpWi({ dataset: { k: 'kw', d: '-1' } })
  assert.equal(S().kw, 5, 'kW stops at 5')
  const html = capAt(window.EKO.state)
  assert.match(textOf(html), /Only 21 free positions in Data Hall 1 East|free positions in Data Hall 1 East/)
  assert.match(html, /data-act="dcCpWi" data-k="kw" data-set="20" aria-pressed="false"/)
  assert.match(html, /data-act="dcCpWi" data-k="hall" data-v="H1E" aria-pressed="true"/)
})

test('Demo: opening Thermal from Capacity offers a way back, and leaving Thermal forgets it', () => {
  const { window, data, thermal } = overview('demo')
  window.EKO = { state: {}, data, go: (...a) => { window.EKO.went = a }, set: patch => Object.assign(window.EKO.state, patch), nowMs: () => Date.now() }
  assert.doesNotMatch(thermal({}), /dcThBack/)
  window.EKO_PLUGIN_ACTS.dcCpOpenRack({ dataset: { hall: 'H1E', row: 'R03', v: 'RK-DC-H1-E03' } })
  assert.deepEqual([window.EKO.state.dcHall, window.EKO.state.dcRow, window.EKO.state.dcThFrom], ['H1E', 'R03', 'capacity'])
  assert.deepEqual(window.EKO.went, ['dc-thermal', 'datacentre', 'thermal'])
  assert.equal(window.EKO.state.dcRack, 'RK-DC-H1-E03', "the rack's own card opens")
  assert.match(textOf(thermal({ dcThFrom: 'capacity' })), /‹? ?Back to Capacity/)
  assert.match(thermal({ dcThFrom: 'capacity' }), /data-act="dcThBack"/)
  window.EKO_PLUGIN_ACTS.dcThBack({ dataset: {} })
  assert.deepEqual(window.EKO.went, ['dc-capacity', 'datacentre', 'capacity'])
  assert.equal(window.EKO.state.dcThFrom, null)
})

test('Demo: What if in Arabic has every word and no raw keys', () => {
  const { capAt } = overview('demo', 'ar')
  const html = capAt({ dcCpTab: 'wi' })
  assert.doesNotMatch(html, /dc\.cp\.|dc\.th\.|undefined|NaN|\[object/)
  assert.match(html, /dcCpWi/)
})

test('Demo: Thermal has the room select, the path, the folding legend and hall cards with the room to add', () => {
  const { thermal } = overview('demo')
  const site = textOf(thermal({}))
  assert.match(site, /Room \/ POD All rooms Data Hall 1 West Data Hall 1 East Data Hall 2 West Data Hall 2 East/)
  assert.match(site, /Rack temperature 18 to 27 °C above 27 °C above 32 °C below 18 °C Hall alarm state Hall outline: hall alarm state normal medium alarm high alarm critical alarm A feed only hall on one feed \(configuration, not an alarm\) · the hall dots use the same colours Marks selected: white outline stale dot: rose more than 5 K in 15 min \(the site's rule, assumed\) Colours: measured/)
  // the cards of the site view carry the lines the Overview keeps behind its info
  assert.match(site, /Data Hall 1 West 515 \/ 1,000 kW Hottest rack inlet 22\.6 °C, band 18 to 27 Feeds A and B available 1 alarm Room to add 485 kW of power, 514 kW of cooling/)
  assert.match(site, /A feed only 536 \/ 1,000 kW Hottest rack inlet 22\.8 °C, band 18 to 27 Feed A only Room to add 464 kW of power, 493 kW of cooling/)
  assert.match(site, /Data Hall 2 East 748 \/ 1,000 kW Hottest rack inlet 31\.1 °C, band 18 to 27 15 racks above the envelope Feeds A and B available 16 alarms Room to add 252 kW of power; cooling 0 available while in thermal alarm, a rule, not a measured figure \(778 of 1,050 kW installed\)/)
  // a group folds: its body goes and the others stay
  const folded = textOf(thermal({ dcLegOff: { hall: true } }))
  assert.doesNotMatch(folded, /Hall outline/)
  assert.match(folded, /Rack temperature 18 to 27 °C/)
  assert.match(thermal({ dcLegOff: { hall: true } }), /data-act="dcLegG" data-v="hall" aria-expanded="false"/)
  // the select, the path
  const hall = thermal({ dcHall: 'H2E' })
  assert.match(hall, /<option value="H2E" selected>/)
  assert.match(textOf(hall), /D E F Choose a row Site › Data Hall 2 East .* Cooling units No unit record for this hall; one supply air point\./)
  const row = thermal({ dcHall: 'H2E', dcRow: 'E' })
  assert.match(textOf(row), /Rack data from the site DCIM, synced \d\d:\d\d \(simulated here\) 01 24\.2/)
  assert.doesNotMatch(textOf(row), /Hot spots by row/)
  assert.match(row, /data-act="dcRow" data-v="E" data-sev="high" aria-pressed="true"/)
})

test('Demo: a rack opens in its own card with its figures, its alarm and the ways on', () => {
  const { thermal, window, data } = overview('demo')
  const card = state => textOf(thermal(state).split('<div class="alcard dcCard dcRk">')[1] || '')
  const e15 = card({ dcHall: 'H2E', dcRow: 'E', dcRack: 'RK-DC-H2-E15' })
  assert.match(e15, /^Back to Row E RK-DC-H2-E15 Data Hall 2 East, Row E Open rack High Not acknowledged in EKO 31\.1 °C, limit 27 °C Inlet 31\.1 °C Outlet 44\.5 °C Delta T 13\.4 K Power draw 12\.3 kW Largest 15 min rise, last hour \+5\.1 K Rack data from the site DCIM, synced \d\d:\d\d \(simulated here\) Show in model Details Trace feeds/)
  assert.match(thermal({ dcHall: 'H2E', dcRow: 'E', dcRack: 'RK-DC-H2-E15' }), /<span class="dcCrumb dcPathR"|class="dcCrumb dcPathR">› <bdi dir="ltr">RK-DC-H2-E15/)
  assert.match(card({ dcHall: 'H1W', dcRow: 'B', dcRack: 'RK-DC-H1-B10' }), /Medium Not acknowledged in EKO 78%, limit 60% Inlet 20\.4 °C Outlet 28\.4 °C Delta T 8\.0 K Power draw 7\.4 kW Largest 15 min rise, last hour \+0\.0 K/)
  // the stale rack shows its age and no figure it cannot read
  assert.match(card({ dcHall: 'H2W', dcRow: 'B', dcRack: 'RK-DC-H2-B12' }), /Inlet \d\d\.\d °C, 24 min ago Outlet - Delta T - Power draw - Largest 15 min rise, last hour - Rack data/)
  // a normal rack has no alarm line
  assert.doesNotMatch(card({ dcHall: 'H2E', dcRow: 'D', dcRack: 'RK-DC-H2-D22' }), /Not acknowledged in EKO/)
  // the acts: a tile opens the rack, Back goes to its row, the legend group folds, Trace feeds goes to the Power chain and back
  window.EKO = { state: {}, data, go: (...a) => { window.EKO.went = a }, set: patch => Object.assign(window.EKO.state, patch), nowMs: () => Date.now() }
  const A = window.EKO_PLUGIN_ACTS, S = window.EKO.state
  A.dcRack({ dataset: { v: 'RK-DC-H2-E15' } })
  assert.deepEqual([S.dcHall, S.dcRow, S.dcRack], ['H2E', 'E', 'RK-DC-H2-E15'])
  A.dcRkBack({ dataset: {} })
  assert.equal(S.dcRack, null); assert.equal(S.dcRow, 'E')
  A.dcLegG({ dataset: { v: 'marks' } }); assert.equal(S.dcLegOff.marks, true)
  A.dcLegG({ dataset: { v: 'marks' } }); assert.equal(S.dcLegOff.marks, false)
  A.dcRkTrace({ dataset: { v: 'RK-DC-H2-E15' } })
  assert.deepEqual([S.dcTrace, S.dcTrHall, S.dcTrRow, S.dcPcFrom, ...window.EKO.went], ['RK-DC-H2-E15', 'H2E', 'E', 'thermal', 'dc-power', 'datacentre', 'power'])
  assert.match(textOf(window.EKO_P.WIDGETS[window.EKO_LAYOUTS['dc-power'].widgets[0].type]({ data, lang: 'en', state: S, t: k => window.EKO_I18N.en[k] ?? k, nowMs: () => Date.now(), navName: () => 'Power chain' })), /Back to Thermal/)
  A.dcPcBack({ dataset: {} })
  assert.deepEqual([S.dcPcFrom, ...window.EKO.went], [null, 'dc-thermal', 'datacentre', 'thermal'])
  assert.equal(S.dcRack, 'RK-DC-H2-E15', 'the rack is still open when Thermal comes back')
  // choosing a hall or a row forgets the rack
  A.dcHall({ dataset: { v: 'H1W' } }); assert.equal(S.dcRack, null)
})

test('Demo: Thermal in Arabic has every word and no raw keys', () => {
  const { thermal, window } = overview('demo', 'ar')
  assert.deepEqual(Object.keys(window.EKO_I18N.en), Object.keys(window.EKO_I18N.ar))
  for (const st of [{}, { dcHall: 'H2E' }, { dcHall: 'H2E', dcRow: 'E', dcRack: 'RK-DC-H2-E15' }, { dcHall: 'H2W', dcRow: 'B', dcRack: 'RK-DC-H2-B12' }])
    assert.doesNotMatch(thermal(st), /dc\.thr\.|dc\.th\.|undefined|NaN|\[object/)
})

test('Demo: the CFD panel shows the scenarios, the pictures, the row table and the racks the model and the sensors disagree on', () => {
  const { thermal, window, data } = overview('demo')
  const open = { dcHall: 'H2E', dcRow: 'E', dcCfd: true }
  const panel = state => { const h = thermal(state); return textOf(h.slice(h.indexOf('CFD (open source'))) }
  assert.doesNotMatch(thermal({ dcHall: 'H2E' }), /CFD \(open source/)
  const E0 = state => ({ data, lang: 'en', state, nowMs: () => Date.now(), t: k => window.EKO_I18N.en[k] ?? k })
  assert.match(window.EKO_DC_TH.cfdButton(E0({})), /data-act="dcCfdOpen">CFD model</, 'the button is on while the panel is shut')
  assert.equal(window.EKO_DC_TH.cfdButton(E0(open)), '', 'and gone while it is open')
  const p = panel(open)
  assert.match(p, /^CFD \(open source solver on this machine\) .*Back to Thermal Colour the racks by Sensors \(measured\) CFD model \(modelled\) A computer simulation of air flow in Data Hall 2 East, run on this machine; it is compared with the sensors and used to test what if cases\. Scenarios, Data Hall 2 East Model v1 Coarse model for comparing scenarios; not calibrated against this room\. model v1 \(4 units assumed at the hall ends\)/)
  assert.match(p, /Base run, the readings at \d\d:\d\d modelled · Inputs: readings at \d\d:\d\d; run 8 min 47 s; energy closure 99\.8 % Row E: the base the scenario compares with Row E at 8\.0 kW a rack modelled · Inputs: readings at \d\d:\d\d; run 9 min 23 s; energy closure 99\.0 % Row E: worst inlet -1\.9 K, mean -1\.5 K against the base run; not calibrated: for comparison Runs are off in this demo; the stored results are shown\./)
  assert.match(p, /Pictures of the air Air paths Warm air envelope Plane at 1\.8 m Clip, one turn Row E, Data Hall 2 East/)
  assert.match(p, /Modelled air temperature, 1\.8 m/)
  assert.match(p, /Row E, Data Hall 2 East: measured and modelled inlet, °C Row D Row E Row F Rack Measured top Modelled top Modelled bottom Difference, K E01 24\.2 \d\d\.\d \d\d\.\d \+\d+\.\d/)
  assert.match(p, /Measured against modelled 81 racks over 3 K · as measured at \d\d:\d\d/)
  // with a rack open the way back says so
  assert.match(panel({ ...open, dcRack: 'RK-DC-H2-E15' }), /Back to rack/)
  // the rack tiles of the hall carry the modelled figure and the difference, and the note says which run
  const row = thermal(open)
  assert.match(textOf(row), /Lower figure: modelled top inlet, Base run, the readings at \d\d:\d\d, model v1/)
  assert.equal((row.match(/class="dcCfdM"/g) || []).length, 30, 'every rack with a reading')
  assert.doesNotMatch(thermal({ dcHall: 'H2E', dcRow: 'E' }), /dcCfdM/)
  // the scenario changes row E only: the base figure of rack 15 against the scenario's
  const base = /E15 31\.0|E15 \d\d\.\d (\d\d\.\d)/.exec(panel(open))
  const scn = /E15 \d\d\.\d (\d\d\.\d)/.exec(panel({ ...open, dcCfdScn: 'row' }))
  assert.ok(base && scn && +base[1] > +scn[1], 'row E at 8 kW is cooler than the base run')
  assert.equal(/Row D.*?D15 \d\d\.\d (\d\d\.\d)/.exec(panel({ ...open, dcCfdRow: 'D' }))[1], /Row D.*?D15 \d\d\.\d (\d\d\.\d)/.exec(panel({ ...open, dcCfdRow: 'D', dcCfdScn: 'row' }))[1], 'the other rows keep the base run')
  // the list opens and is sorted by the size of the difference
  const list = panel({ ...open, dcCfdVs: true })
  assert.match(list, /RK-DC-H2-\w\d\d \+\d+\.\d K/)
  const ds = [...list.matchAll(/RK-DC-H2-\w\d\d \+?(-?\d+\.\d) K/g)].map(m => Math.abs(+m[1]))
  assert.ok(ds.length === 81 && ds.every((v, i) => !i || ds[i - 1] >= v), 'sorted, all 81')
  // the acts
  window.EKO = { state: {}, data, go: () => {}, set: patch => Object.assign(window.EKO.state, patch), nowMs: () => Date.now() }
  const A = window.EKO_PLUGIN_ACTS, S = window.EKO.state
  A.dcHall({ dataset: { v: 'H1W' } }); A.dcCfdOpen({ dataset: {} })
  assert.deepEqual([S.dcCfd, S.dcHall, S.dcRack], [true, 'H2E', null], 'the panel is the airflow model hall\'s')
  A.dcCfdScn({ dataset: { v: 'row' } }); assert.equal(S.dcCfdScn, 'row')
  A.dcCfdRack({ dataset: { v: 'RK-DC-H2-F07' } })
  assert.deepEqual([S.dcCfd, S.dcHall, S.dcRow, S.dcRack], [false, 'H2E', 'F', 'RK-DC-H2-F07'])
  A.dcCfdOpen({ dataset: {} }); A.dcCfdClose({ dataset: {} }); assert.equal(S.dcCfd, false)
  A.dcCfdOpen({ dataset: {} }); A.dcRack({ dataset: { v: 'RK-DC-H2-E15' } }); assert.equal(S.dcCfd, false, 'a rack tile leaves the panel')
})

test('Demo: the CFD pictures are the stored renders of the chosen run, open large with their caption and close again', () => {
  const { thermal, window, data } = overview('demo')
  const cfdDir = new URL('../static/dashboard/modules/datacentre/cfd/', import.meta.url)
  const open = { dcHall: 'H2E', dcRow: 'E', dcCfd: true }
  const P = '/static/dashboard/modules/datacentre/cfd/'
  const html = thermal(open), srcs = [...html.matchAll(/<img src="([^"]+)"/g)].map(m => m[1])
  assert.deepEqual(srcs, ['thumb_streamlines', 'thumb_iso27', 'thumb_slice18', 'thumb_turntable'].map(f => P + 'base/' + f + '.png').concat(P + 'base/slice.png'), 'four tiles and the slice, of the base run')
  assert.deepEqual([...thermal({ ...open, dcCfdScn: 'row' }).matchAll(/<img src="([^"]+)"/g)].map(m => m[1].split('/').slice(-2, -1)[0]), Array(5).fill('row'), 'the row run has its own')
  assert.equal((html.match(/class="dcCfdPlay"/g) || []).length, 1, 'only the clip carries the play mark')
  for (const sc of ['base', 'row'])
    for (const f of ['streamlines.png', 'iso27.png', 'slice18.png', 'turntable.gif', 'slice.png', 'thumb_streamlines.png', 'thumb_iso27.png', 'thumb_slice18.png', 'thumb_turntable.png'])
      assert.ok(fs.statSync(new URL(sc + '/' + f, cfdDir)).size > 10000, sc + '/' + f + ' is shipped with the module')
  // open large: the picture, its title, the caption and Close
  const big = (pic, scn) => { const h = thermal({ ...open, dcCfdPic: pic, dcCfdScn: scn }); const i = h.indexOf('<div class="dcCfdOv"'); return { h: h.slice(i), t: textOf(h.slice(i)) } }
  assert.equal(thermal(open).includes('dcCfdOv'), false, 'nothing is large until a picture is pressed')
  const cap = /Modelled, computed on this machine · Base run, the readings at \d\d:\d\d · model v1 · Inputs: readings at \d\d:\d\d; run 8 min 47 s; energy closure 99\.8 % · open source, run on this computer · fixed 18 to 40 °C scale; air above 40 °C shows as 40 °C/
  const a = big('streamlines', 'base'); assert.match(a.t, /^Air paths Close .*Modelled, computed/); assert.match(a.t, cap); assert.ok(a.h.includes(P + 'base/streamlines.png"'))
  assert.match(big('slice', 'row').t, /^Modelled air temperature, 1\.8 m Close Modelled, computed on this machine · Row E at 8\.0 kW a rack · model v1 · Inputs: readings at \d\d:\d\d; run 9 min 23 s; energy closure 99\.0 %/)
  assert.match(big('turntable', 'base').t, /the clip plays in this view$/)
  assert.ok(big('turntable', 'row').h.includes(P + 'row/turntable.gif"'))
  assert.match(big('slice18', 'base').t, /^Modelled air temperature, 1\.8 m Close/)
  // the acts
  window.EKO = { state: {}, data, go: () => {}, set: patch => Object.assign(window.EKO.state, patch), nowMs: () => Date.now() }
  const A = window.EKO_PLUGIN_ACTS, S = window.EKO.state
  A.dcCfdPic({ dataset: { v: 'iso27' } }); assert.equal(S.dcCfdPic, 'iso27')
  A.dcCfdPicBg({}, { target: {} }); assert.equal(S.dcCfdPic, 'iso27', 'a press inside the picture box keeps it')
  const bg = {}; A.dcCfdPicBg(bg, { target: bg }); assert.equal(S.dcCfdPic, null, 'a press outside closes it')
  A.dcCfdPic({ dataset: { v: 'slice' } }); A.dcCfdPic({ dataset: { v: '' } }); assert.equal(S.dcCfdPic, null)
})

test('Demo: the CFD panel in Arabic has every word and no raw keys', () => {
  const { thermal, window } = overview('demo', 'ar')
  assert.deepEqual(Object.keys(window.EKO_I18N.en), Object.keys(window.EKO_I18N.ar))
  for (const st of [{ dcHall: 'H2E', dcRow: 'E', dcCfd: true }, { dcHall: 'H2E', dcRow: 'D', dcCfd: true, dcCfdScn: 'row', dcCfdVs: true, dcCfdPic: 'turntable', dcRack: 'RK-DC-H2-E15' }, { dcHall: 'H2E', dcCfd: true, dcCfdPic: 'slice' }])
    assert.doesNotMatch(thermal(st), /dc\.cfd\.|dc\.thr\.|undefined|NaN|\[object/)
})

test('Demo: Open rack shows the figures, the alarm line and the four tabs, with the finding, procedure and work orders under them', () => {
  const { thermal, window, data } = overview('demo')
  const card = state => textOf(thermal(state).split('<div class="alcard dcCard dcRk dcRo">')[1] || 'NONE')
  const base = { dcHall: 'H2E', dcRow: 'E', dcRack: 'RK-DC-H2-E15', dcRoOpen: 'RK-DC-H2-E15' }
  assert.equal(card({ ...base, dcRoOpen: null }), 'NONE', 'the rack card is shown until the rack is opened')
  assert.equal(card({ ...base, dcRoOpen: 'RK-DC-H2-E14' }), 'NONE', 'another rack was the one opened')
  const e = card(base)
  assert.match(e, /^RK-DC-H2-E15 Data Hall 2 East, Row E Top 31\.1 °C Middle 27\.8 °C Bottom 23\.6 °C Outlet 44\.5 °C Strip A 6\.2 kW Strip B 6\.2 kW Rack data from the site DCIM, synced \d\d:\d\d \(simulated here\) Rack inlet above the recommended envelope \d\d:\d\d Not acknowledged in EKO 31\.1 °C, limit 27 °C Close rack Details Trace feeds Show in model Elevation Power Thermal CFD U42 U36 U30 U24 U18 U12 U6 U1 Rack positions, U42 to U1 Blanking panel Server Cable manager Switch Patch panel Hover a position for its name; select it to see it here\. Finding Top inlet 31\.1 °C/)
  assert.equal((e.match(/synced/g) || []).length, 1, 'the DCIM sync line once')
  assert.match(e, /Site procedure for this alarm .*Work orders on this rack WO-4131 Corrective repair Closed repair 33 h 59 min/)
  // the elevation: one button for each thing in the rack, the one pressed is named
  const html = thermal({ ...base, dcRoU: 35 })
  assert.equal((html.match(/class="dcRoItem"/g) || []).length, 25, 'one button for each server, blanking panel, cable manager, switch and patch panel, the fitted server in place of the panel it covers')
  assert.match(card({ ...base, dcRoU: 35 }), /Server, U35 to U36 Finding/)
  assert.match(card({ ...base, dcRoU: 40 }), /Cable manager, U40 Finding/)
  // the alarm opens in place
  const al = card({ ...base, dcRoAl: 'dc-RK-DC-H2-E15' })
  assert.match(al, /What it means Rack inlet above the recommended envelope What to do Check the rack's blanking panels .* Acknowledge in EKO Recorded in EKO only; acknowledge at the source too where the site procedure asks\. Open in Alarm Center Investigate Close rack/)
  // power
  const pw = card({ ...base, dcRoTab: 'power' })
  assert.match(pw, /Rack power Strip A \(feed A\) 6\.2 kW · 50% of the rack Strip B \(feed B\) 6\.2 kW · 50% of the rack Rack total 12\.3 kW · one strip rated 22\.2 kVA Feeds Feed A PDU-H2E-A online · \d+ kW, \d+% loaded Feed B PDU-H2E-B online · \d+ kW, \d+% loaded No maintenance window on this room's feeds Finding/)
  assert.match(card({ dcHall: 'H1W', dcRow: 'B', dcRack: 'RK-DC-H1-B10', dcRoOpen: 'RK-DC-H1-B10', dcRoTab: 'power' }), /Strip A \(feed A\) 1\.6 kW · 22% of the rack Strip B \(feed B\) 5\.8 kW · 78% of the rack/)
  assert.match(card({ dcHall: 'H1E', dcRow: 'E', dcRack: 'RK-DC-H1-E15', dcRoOpen: 'RK-DC-H1-E15', dcRoTab: 'power' }), /Feed B PDU-H1E-B in its maintenance window Maintenance window on PDU-H1E-B: WO-7299/)
  // thermal: four lines with their 24 h, the rank and the band
  const th = card({ ...base, dcRoTab: 'thermal' })
  assert.match(th, /Last 24 h Inlet, top 31\.1 °C Inlet, middle 27\.8 °C Inlet, bottom 23\.6 °C Outlet \(rear\) 44\.5 °C Rank in row E 1 of 30, the warmest ASHRAE band, top inlet 15 18 27 32 31\.1 °C: above the recommended 27 °C, under the allowable 32 °C Finding/)
  assert.equal((thermal({ ...base, dcRoTab: 'thermal' }).match(/<svg class="dcRoSpark"/g) || []).length, 4)
  assert.match(card({ dcHall: 'H2E', dcRow: 'D', dcRack: 'RK-DC-H2-D22', dcRoOpen: 'RK-DC-H2-D22', dcRoTab: 'thermal' }), /Rank in row D \d+ of 30 ASHRAE band, top inlet 15 18 27 32 24.7 °C: within the recommended 18 to 27 °C Work orders on this rack/)
  assert.match(card({ dcHall: 'H2W', dcRow: 'B', dcRack: 'RK-DC-H2-B12', dcRoOpen: 'RK-DC-H2-B12', dcRoTab: 'thermal' }), /No reading for 24 min: the 24 h lines and the band are not shown\./)
  // cfd
  assert.match(card({ ...base, dcRoTab: 'cfd' }), /Modelled inlet, model v1 Coarse model for comparing scenarios; not calibrated against this room\. Open the hall's CFD panel Modelled values come from the hall model; open the hall's CFD panel for the pictures\. Measured top now 31\.1 °C · modelled, model v1 · open source, run on this computer Modelled top \d+\.\d °C, bottom \d+\.\d °C: \+\d+\.\d K against the sensor Base run, the readings at \d\d:\d\d modelled/)
  // the acts
  window.EKO = { state: {}, data, go: (...a) => { window.EKO.went = a }, set: patch => Object.assign(window.EKO.state, patch), nowMs: () => Date.now() }
  const A = window.EKO_PLUGIN_ACTS, S = window.EKO.state
  A.dcRack({ dataset: { v: 'RK-DC-H2-E15' } }); A.dcRkOpen({ dataset: {} })
  assert.equal(S.dcRoOpen, 'RK-DC-H2-E15')
  A.dcRoTab({ dataset: { v: 'power' } }); assert.equal(S.dcRoTab, 'power')
  A.dcRoU({ dataset: { v: '35' } }); assert.equal(S.dcRoU, 35); A.dcRoU({ dataset: { v: '35' } }); assert.equal(S.dcRoU, null, 'pressed again lets go')
  A.dcRoAl({ dataset: { v: 'dc-RK-DC-H2-E15' } }); assert.equal(S.dcRoAl, 'dc-RK-DC-H2-E15'); A.dcRoAl({ dataset: { v: 'dc-RK-DC-H2-E15' } }); assert.equal(S.dcRoAl, null)
  A.dcRoAlarm({ dataset: { v: 'dc-RK-DC-H2-E15' } })
  assert.deepEqual([S.dcAlSel, ...window.EKO.went], ['dc-RK-DC-H2-E15', 'dc-triage', 'datacentre', 'triage'])
  A.dcRoCfd({ dataset: {} }); assert.equal(S.dcCfd, true); assert.equal(S.dcRack, 'RK-DC-H2-E15', 'the rack stays open under the panel')
  A.dcRoClose({ dataset: {} }); assert.equal(S.dcRoOpen, null)
  A.dcRack({ dataset: { v: 'RK-DC-H2-E14' } }); A.dcRkOpen({ dataset: {} }); A.dcRack({ dataset: { v: 'RK-DC-H2-E16' } }); assert.equal(S.dcRoOpen, null, 'another rack tile shuts it')
})

test('Demo: Open rack in Arabic has every word and no raw keys', () => {
  const { thermal, window } = overview('demo', 'ar')
  assert.deepEqual(Object.keys(window.EKO_I18N.en), Object.keys(window.EKO_I18N.ar))
  const base = { dcHall: 'H2E', dcRow: 'E', dcRack: 'RK-DC-H2-E15', dcRoOpen: 'RK-DC-H2-E15', dcRoAl: 'dc-RK-DC-H2-E15' }
  for (const tab of ['elev', 'power', 'thermal', 'cfd'])
    assert.doesNotMatch(thermal({ ...base, dcRoTab: tab, dcRoU: 35 }), /dc\.ro\.|dc\.thr\.|dc\.cfd\.|undefined|NaN|\[object/)
})

test('Demo: KPIs Energy gives the six tiles, the PUE chart and where the power goes, for one hour and for 24 hours', () => {
  const { kpiAt } = overview('demo')
  const h1 = textOf(kpiAt({})), h24 = textOf(kpiAt({ dcKpP: '24h' }))
  assert.match(h1, /^Row E, Data Hall 2 East: \d+% of the period above the recommended envelope Room \/ POD/.source ? /^Row E, Data Hall 2 East: \d+% of the period above the recommended envelope Room \/ POD All rooms (?:Data Hall \d \w+ )+\d\d:\d\d to \d\d:\d\d Period 1 h 24 h Correlation Energy Thermal Utilisation Energy and water/ : /x/)
  assert.match(h1, /PUE, last 60 min 1\.\d\d category 1, facility over IT at the UPS output CUE \(interim\), last 60 min 0\.\d\d kgCO2e\/kWh grid factor is a stand in Cooling per kW of IT \(UPS output\) 0\.\d\d kW\/kW \d\d% of facility power CO2 as calculated \d\.\d\d t CO2e \d\d:\d\d to \d\d:\d\d location based, one grid factor WUE no source point on this site Mean work order duration \(raised to closed\), last 90 days 65\.3 h 57 corrective orders closed/)
  assert.match(h1, /PUE and where the power goes, \d\d:00 to \d\d:00 .*iPUE PUE 1\.\d\d, \d\d:00 to \d\d:00 (?:Meters are read every 60 s; .* )?Where the facility power goes, \d\d:00 to \d\d:00 \([\d,]+ kW\) IT at the UPS output, hourly [\d,]+ kW 7\d% Cooling and fans [\d,]+ kW \d\d% UPS and distribution losses \(remainder\) \d+ kW \d\.\d% Other 34 kW 1\.0%/)
  assert.match(h24, /PUE, last 24 hours 1\.\d\d .*CUE \(interim\), last 24 hours .*CO2 as calculated \d\d\.\d\d t CO2e \d+ \w+ \d\d:\d\d to \d+ \w+ \d\d:\d\d/)
  assert.match(h24, /PUE and where the power goes, last 24 hours iPUE 1\.0 1\.1 1\.2 1\.3 1\.4 1\.5 PUE 1\.\d\d, \d\d:00 to \d\d:00 (?:(?:\d+ \w+ )?\d\d:00 ){5,8}/)   // the axis names the day only where it turns, so the labels depend on the hour
  assert.match(h24, /^Row E, Data Hall 2 East: \d% of the period/, '24 hours holds the row above the line for a small share')
  // the tiles are one calculation: CUE is the grid factor times PUE, CO2 the facility energy times it
  const html = kpiAt({ dcKpP: '24h' }), fig = re => +re.exec(textOf(html))[1]
  const pue = fig(/PUE, last 24 hours (\d\.\d\d)/), cue = fig(/CUE \(interim\), last 24 hours (\d\.\d\d)/)
  assert.ok(Math.abs(cue - 0.4 * pue) < 0.011, 'CUE = 0.4 x PUE')
  // the split bar adds up to the whole hour
  const widths = [...html.matchAll(/<i data-k="\w+" style="inline-size:([\d.]+)%"/g)].map(m => +m[1])
  assert.equal(widths.length, 4); assert.ok(Math.abs(widths.reduce((a, b) => a + b, 0) - 100) < 0.05)
  assert.equal((html.match(/class="dcKpLine"/g) || []).length, 1, 'one PUE line over the 24 hours')
  assert.equal(kpiAt({}).includes('class="dcKpLine"'), false, 'one hour is a dot on the axis')
})

test('Demo: KPIs Thermal gives the worst inlet, the hours each row spent in each band and the 24 hour chart', () => {
  const { kpiAt, thermal } = overview('demo')
  const one = textOf(kpiAt({ dcKpTab: 'thermal' }))
  assert.match(one, /Room \/ POD All rooms Data Hall 1 West Data Hall 1 East Data Hall 2 West Data Hall 2 East .* Worst inlet now 31\.1 °C RK-DC-H2-E15 row E, Data Hall 2 East above the recommended envelope Thermal Show in model Time in the ASHRAE envelope, by row Data Hall 1 West Row A 100% · 0% · 0% Row B 100% · 0% · 0% Row C 100% · 0% · 0% Data Hall 1 East Row D/)
  assert.match(one, /Data Hall 2 East Row D 100% · 0% · 0% Row E (\d\d)% · (\d\d)% · 0% above 27 °C since \d\d:\d\d · rack alarms since \d\d:\d\d Row F 100% · 0% · 0% Recommended 18 to 27 °C Allowable A1 27 to 32 °C Outside the allowable \(above 32 °C or below 15 °C\)/)
  const [, rec1, alw1] = /Data Hall 2 East Row D .*? Row E (\d+)% · (\d+)% · 0%/.exec(one); assert.equal(+rec1 + +alw1, 100)
  const day = textOf(kpiAt({ dcKpTab: 'thermal', dcKpP: '24h' })), [, rec24, alw24] = /Data Hall 2 East Row D .*? Row E (\d+)% · (\d+)% · 0%/.exec(day)
  assert.ok(+alw24 <= 3 && +alw24 > 0 && +alw1 > +alw24, 'the same minutes are a larger share of an hour than of a day')
  assert.match(day, /Time in the ASHRAE envelope per row, last 24 hours 100% 50% 0% A B C Data Hall 1 West D E F Data Hall 1 East A B C Data Hall 2 West D E F Data Hall 2 East/)
  // the room select keeps that room's rows in the bars; the chart and the banner stay the site's
  const room = textOf(kpiAt({ dcKpTab: 'thermal', dcKpRoom: 'H2E' }))
  assert.match(room, /Time in the ASHRAE envelope, by row Data Hall 2 East Row D 100% · 0% · 0% Row E .* Row F 100% · 0% · 0% Recommended/)
  assert.doesNotMatch(room.split('Time in the ASHRAE envelope per row')[0], /Data Hall 1 West Row A/)
  assert.match(room, /Time in the ASHRAE envelope per row, last 24 hours .*Data Hall 1 West/)
  assert.match(room, /^Row E, Data Hall 2 East: \d+% of the period/)
  // the banner and the worst inlet tile open the rack in Thermal, and Thermal offers the way back to KPIs
  const html = kpiAt({ dcKpTab: 'thermal' })
  assert.match(html, /data-act="dcKpRack" data-v="RK-DC-H2-E\d\d" data-hall="H2E" data-row="E"/)
  assert.match(html, /<button type="button" class="dcAction" data-sev="high" data-act="dcKpRack"/)
  assert.match(textOf(thermal({ dcHall: 'H2E', dcRow: 'E', dcThFrom: 'kpi' })), /Back to KPIs/)
})

test('Demo: KPIs Utilisation reuses the Capacity figures for the room and works out each row by the same rules', () => {
  const { kpiAt, capAt } = overview('demo')
  const all = textOf(kpiAt({ dcKpTab: 'util' })), room = textOf(kpiAt({ dcKpTab: 'util', dcKpRoom: 'H2E' }))
  assert.match(room, /Days to 80 percent power 75 days Data Hall 2 East · range 57 to 110 days Capacity Power, cooling and space by room and row Room or row Power Cooling Space Limit Data Hall 2 East 75% 74% 94% cooling Row D \d+% \d+% \d+% \w+ Row E \d+% \d+% \d+% \w+ Row F \d+% \d+% \d+% \w+ Bold: the limit · framed: 80% or more \(the capacity plan's line\)/)
  assert.match(textOf(capAt({})), /Days to 80 percent power 75 days/, 'the same figure as the Capacity page')
  for (const h of ['Data Hall 1 West', 'Data Hall 1 East', 'Data Hall 2 West']) assert.ok(all.includes(h + ' '))
  // a row's share of the hall is its own: the three rows of H2E average to the hall's
  const html = kpiAt({ dcKpTab: 'util', dcKpRoom: 'H2E' }), cells = [...html.matchAll(/data-lim="(\d)" data-hi="(\d)" data-u="(\d)"><span>(\d+)%/g)]
  assert.equal(cells.length, 12, 'four lines of three cells')
  const p = i => +cells[i * 3][4], mean = (p(1) + p(2) + p(3)) / 3
  assert.ok(Math.abs(mean - p(0)) < 1.5, 'rows average to the room: ' + [p(0), p(1), p(2), p(3)])
  for (let i = 0; i < 4; i++) { const v = [0, 1, 2].map(k => +cells[i * 3 + k][4]); assert.equal(cells.slice(i * 3, i * 3 + 3).filter(c => c[1] === '1').length >= 1, true); assert.equal(cells.slice(i * 3, i * 3 + 3).every((c, k) => c[2] === (v[k] >= 80 ? '1' : '0')), true, 'framed from 80 %') }
})

test('Demo: KPIs Energy and water adds the month, the days and the months, and every row of By period agrees with the tiles', () => {
  const { kpiAt } = overview('demo')
  const w = textOf(kpiAt({ dcKpTab: 'water' }))
  assert.match(w, /Site totals, month to date to \d\d:\d\d; the periods are rows of the table below Energy Thermal Utilisation Energy and water Facility energy [\d,.]+ MWh month to date, to \d\d:00 IT energy [\d,.]+ MWh month to date, at the UPS output Period PUE 1\.\d\d month to date, category 1 Last 28 days run rate \d\d\.\d MWh a day mean of the 28 full days to \d+ \w+ Peak hourly demand this month [\d,]+ kW \d\d% of the 6,500 kW contracted maximum \(assumed\)/)
  assert.match(w, /Daily energy, last 30 days MWh 0 50 100 .*Monthly energy, last 12 months MWh 0 1,500 3,000 .*Jan.*Dec.*By period Period Facility, MWh IT, MWh Period PUE 1 h [\d.]+ [\d.]+ 1\.\d\d 24 h [\d,.]+ [\d,.]+ 1\.\d\d 30 d [\d,.]+ [\d,.]+ 1\.\d\d 12 m [\d,.]+ [\d,.]+ 1\.\d\d Water WUE not metered Water use not metered Point needed/)
  const n = re => +re.exec(w)[1].replace(/,/g, '')
  const fac = n(/Facility energy ([\d,.]+) MWh/), it = n(/IT energy ([\d,.]+) MWh/), pue = n(/Period PUE (\d\.\d\d)/)
  assert.ok(Math.abs(fac / it - pue) < 0.012, 'period PUE = facility over IT')
  assert.ok(Math.abs(n(/30 d ([\d,.]+)/) / 30 - n(/mean of the 28 full days to \d+ \w+ |run rate (\d\d\.\d)/)) < 40)
  const run = n(/Last 28 days run rate (\d\d\.\d)/), d30 = n(/30 d ([\d,.]+)/)
  assert.ok(Math.abs(d30 / 30 - run) < 1.5, 'the 30 day row and the 28 day run rate are one level')
  const day = textOf(kpiAt({ dcKpTab: 'thermal' })), one = n(/1 h ([\d.]+)/), h1 = textOf(kpiAt({}))
  assert.equal((kpiAt({ dcKpTab: 'water' }).match(/class="dcKpBf"/g) || []).length, 42, '30 days and 12 months')
  assert.equal((kpiAt({ dcKpTab: 'water' }).match(/data-partial="1"/g) || []).length, 4, 'today and this month so far, both bars')
  // the 24 h row is the 24 h tile
  const t24 = textOf(kpiAt({ dcKpP: '24h' })), by = /24 h [\d,.]+ [\d,.]+ (\d\.\d\d)/.exec(w)[1], tile = /PUE, last 24 hours (\d\.\d\d)/.exec(t24)[1]
  assert.equal(by, tile); assert.ok(one > 2 && one < 5); assert.ok(day.length > 0 && h1.length > 0)
})

test('Demo: KPIs acts change the tab, the period and the room, and open Thermal with the way back', () => {
  const { window, data, thermal, kpiAt } = overview('demo')
  window.EKO = { state: {}, data, go: (...a) => { window.EKO.went = a }, set: patch => Object.assign(window.EKO.state, patch), nowMs: () => Date.now() }
  const A = window.EKO_PLUGIN_ACTS, S = window.EKO.state
  A.dcKpTab({ dataset: { v: 'util' } }); assert.equal(S.dcKpTab, 'util')
  A.dcKpP({ dataset: { v: '24h' } }); assert.equal(S.dcKpP, '24h'); A.dcKpP({ dataset: { v: '1h' } }); assert.equal(S.dcKpP, '1h')
  A.dcKpRoom({ value: 'H2E' }); assert.equal(S.dcKpRoom, 'H2E'); A.dcKpRoom({ value: '' }); assert.equal(S.dcKpRoom, '')
  A.dcKpRack({ dataset: { v: 'RK-DC-H2-E15', hall: 'H2E', row: 'E' } })
  assert.deepEqual([S.dcHall, S.dcRow, S.dcRack, S.dcThFrom, ...window.EKO.went], ['H2E', 'E', 'RK-DC-H2-E15', 'kpi', 'dc-thermal', 'datacentre', 'thermal'])
  A.dcKpHall({ dataset: { v: 'H1W' } }); assert.deepEqual([S.dcHall, S.dcRow, S.dcRack, S.dcThFrom], ['H1W', null, null, 'kpi'])
  A.dcKpRow({ dataset: { hall: 'H2E', v: 'F' } }); assert.deepEqual([S.dcHall, S.dcRow, S.dcRack], ['H2E', 'F', null])
  A.dcThBack({ dataset: {} }); assert.deepEqual(window.EKO.went, ['dc-kpi', 'datacentre', 'kpi'], 'Back returns to KPIs')
  A.dcKpCap({ dataset: {} }); assert.deepEqual(window.EKO.went, ['dc-capacity', 'datacentre', 'capacity'])
})

test('Demo: KPIs in Arabic has every word and no raw keys', () => {
  const { kpiAt, window } = overview('demo', 'ar')
  assert.deepEqual(Object.keys(window.EKO_I18N.en), Object.keys(window.EKO_I18N.ar))
  for (const tab of ['energy', 'thermal', 'util', 'water']) for (const dcKpP of ['1h', '24h']) {
    const html = kpiAt({ dcKpTab: tab, dcKpP, dcKpRoom: tab === 'util' ? 'H2E' : '' })
    assert.doesNotMatch(html, /dc\.kpi\.|dc\.cp\.|undefined|NaN|\[object/)
  }
  assert.match(textOf(kpiAt({})), /^الصف .*القاعة|PUE، آخر 60 دقيقة/)
})

const pops = html => [...html.matchAll(/data-info="([^"]*)"/g)].map(m => m[1].replace(/\n/g, ' // ').replace(/&quot;/g, '"').replace(/&amp;/g, '&'))
const popStub = w => { w.EKO_TIP = { info: text => `<i data-info="${text.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></i>` } }

test('Demo: Efficiency in a normal day gives the status line, four tiles that match KPIs, the chart and three quiet rules', () => {
  const { effAt, kpiAt, window } = overview('demo'), now = () => Date.parse('2026-12-12T10:28:00')
  popStub(window)
  const html = effAt({}, now), h = textOf(html)
  assert.match(h, /^No efficiency finding in the last 24 h · PUE 1\.\d\d over the last 60 minutes Normal PUE, last 60 min 1\.\d\d category 1, facility over IT at the UPS output CUE, last 60 min 0\.\d\d kgCO2e\/kWh grid factor is a stand in Cooling energy \/ IT energy \(CLF\), last 60 min 0\.\d\d cooling and fans over IT at the UPS output Cooling system, estimated 1\.\d kW per ton chillers, pumps and fans over the IT heat; no chilled water flow meter on this site; design curve not in the site data PUE and the outdoor air, last 24 hours Anomaly rules, last 24 h PUE and the outdoor air, last 24 hours PUE Outdoor air, °C 1\.35 1\.40 1\.45 28 16 /)
  assert.match(h, /1\.\d\d at 10:28 11 Dec 10:38 .*PUE rises and falls with the outdoor air; the band is the same hour yesterday PUE Band, same hour yesterday Outdoor air$/)
  assert.equal(html.includes('data-sev="ok"'), true); assert.equal(html.includes('data-sev="finding"'), false)
  assert.equal((html.match(/class="dcKpLine"/g) || []).length, 1); assert.ok(html.includes('class="dcEfBand"') && html.includes('class="dcEfAir"'))
  assert.equal(html.includes('dcEfFind'), false, 'no finding window to shade')
  // the tiles are the KPIs page's own numbers at the same minute
  const k = textOf(kpiAt({}, now)), fig = (t, re) => +re.exec(t)[1]
  assert.equal(fig(h, /PUE, last 60 min (\d\.\d\d)/), fig(k, /PUE, last 60 min (\d\.\d\d)/))
  assert.equal(fig(h, /CUE, last 60 min (\d\.\d\d)/), fig(k, /CUE \(interim\), last 60 min (\d\.\d\d)/))
  assert.equal(fig(h, /last 60 min (\d\.\d\d) cooling and fans/), fig(k, /Cooling per kW of IT \(UPS output\) (\d\.\d\d)/))
  const clf = fig(h, /last 60 min (\d\.\d\d) cooling and fans/), kwt = fig(h, /estimated (\d\.\d) kW per ton/)
  assert.ok(Math.abs(kwt - clf * 3.517) < 0.06, 'kW per ton = cooling per kW of IT x 3.517')
  // the popovers
  const p = pops(html)
  assert.ok(p[0].startsWith('the last 60 minutes, over the IT at the UPS output (the racks plus the PDU losses)') && /PUE 1\.\d\d = incomer [\d,]+ kWh \/ UPS output [\d,]+ kWh, 09:28 to 10:28\./.test(p[0]))
  assert.match(p[1], /^Grid factor x PUE, last 60 minutes: 0\.4 x 1\.\d\d = 0\.\d\d kgCO2e per kWh of IT\. The KPIs page's CUE at 1 h is the same calculation\./)
  assert.match(p[2], /^CLF, cooling load factor: cooling plant and fan kWh over IT kWh at the UPS output, last 60 minutes: [\d,]+ \/ [\d,]+ kWh = 0\.\d\d\./)
  assert.match(p[3], /times 3\.517 kW of heat per ton of refrigeration = 1\.\d kW per ton\./)
  assert.match(p[4], /^air-cooled chillers without economisers: no free cooling at the 7 °C chilled water.*WUE: not configured; the chillers are air-cooled, with no water meter for cooling\./)
  // the rules
  const r = effAt({ dcEfTab: 'rules' }, now), t = textOf(r)
  assert.match(t, /Anomaly rules, last 24 h PUE drift PUE outside the band of the same hour yesterday no finding in 24 h · interim PUE 1\.\d\d, band 1\.\d\d 0 findings .* Chiller short cycling a chiller starting and stopping more than 3 times in 2 h \(limit from the site data\) no finding in 24 h 0 findings .* PDU feed imbalance \(A and B\) one feed of a PDU pair carrying much more than the other \(spread over 30% for 60 min\) no finding in 24 h 0 findings .* finding near the limit rule paused or no data \(PDU-H1E-B maintenance window 08:58 to 12:58\)$/)
  const rp = pops(r)
  assert.equal(rp[4].startsWith('Each rule describes what the histories show and says nothing about what comes next // No finding in the last 24 h // Rule based, configured per site'), true, 'the No finding line is the Normal state')
  assert.match(rp[5], /^Rule: interim PUE \(trailing 60 min, category 1\) above the mean plus 2 standard deviations of the same clock hour 24 h earlier, for 30 minutes in a row\./)
  assert.match(rp[5], /Longest run above the band in 24 h: \d+ min/)
  assert.match(rp[6], /^Rule: a chiller with more than 3 start and stop cycles in any 2 h .*6 chillers; 4 running; no start or stop in 24 h; no chiller over 3 cycles in 2 h/, 'a day after the trip it is out of the 24 hours')
  assert.match(pops(effAt({ dcEfTab: 'rules' }))[6], /6 chillers; 4 running; 1 stop \(CH-DC-GF-03 trip, \d\d:\d\d\) and 1 start \(standby\) in 24 h; no chiller over 3 cycles in 2 h/, 'the trip and the standby start are counted')
  assert.match(rp[7], /Data Hall 1 East: PDU-H1E-A 544 kW, PDU-H1E-B 0 kW; in a maintenance window now, excluded .*Data Hall 2 East: PDU-H2E-A 379 kW, PDU-H2E-B 379 kW; largest spread 0%/)
  assert.match(rp[7], /Excludes: a pair with either PDU in a maintenance window \(PDU-H1E-B, WO-7299, 08:58 to 12:58\)/)
  assert.equal(rp.some(x => /No finding in the last 24 h/.test(x)), true)
  assert.equal((r.match(/data-k="excl"/g) || []).length, 2, 'the PDU window is drawn on its strip, and in the legend')
})

test('Demo: Efficiency with a finding says so in the status line, the row and the chart, and nowhere says No finding', () => {
  const { effAt, window } = overview('demo'), now = () => Date.parse('2026-12-09T22:28:00')
  popStub(window)
  const html = effAt({}, now), h = textOf(html)
  assert.match(h, /^PUE drift: finding 14:06 to 14:\d\d · PUE 1\.\d\d over the last 60 minutes Finding PUE, last 60 min/)
  assert.match(html, /<button type="button" class="dcAction" data-sev="finding" data-act="dcEfTab" data-v="rules"/)
  assert.ok(html.includes('class="dcEfFind"'), 'the window is shaded in the finding style')
  assert.match(h, /PUE Band, same hour yesterday Outdoor air Finding$/)
  const r = effAt({ dcEfTab: 'rules' }, now), t = textOf(r)
  assert.match(t, /PUE drift PUE outside the band of the same hour yesterday finding: above the band from 14:06 to 14:\d\d 1 finding /)
  assert.match(t, /Chiller short cycling .* no finding in 24 h 0 findings .* PDU feed imbalance/)
  assert.equal((r.match(/data-n="1"/g) || []).length, 2, 'the strip and the count of that row')
  assert.equal(pops(r).some(x => /No finding in the last 24 h/.test(x)), false)
  assert.equal(r.includes('data-tone="finding"'), true)
  assert.equal(/class="dcAction"[^>]*data-sev="(critical|high|medium)"/.test(html), false, 'a finding is not an alarm colour')
})

test('Demo: Efficiency acts open the rules tab from the banner and keep the tab', () => {
  const { window, data } = overview('demo')
  window.EKO = { state: {}, data, set: patch => Object.assign(window.EKO.state, patch) }
  const A = window.EKO_PLUGIN_ACTS
  A.dcEfTab({ dataset: { v: 'rules' } }); assert.equal(window.EKO.state.dcEfTab, 'rules')
  A.dcEfTab({ dataset: { v: 'chart' } }); assert.equal(window.EKO.state.dcEfTab, 'chart')
  A.dcEfTab({ dataset: { v: 'x' } }); assert.equal(window.EKO.state.dcEfTab, 'chart')
})

test('Demo: Efficiency in Arabic has every word and no raw keys', () => {
  const { effAt, window } = overview('demo', 'ar'), now = () => Date.parse('2026-12-12T10:28:00')
  assert.deepEqual(Object.keys(window.EKO_I18N.en), Object.keys(window.EKO_I18N.ar))
  for (const tab of ['chart', 'rules']) for (const n of [now, () => Date.parse('2026-12-09T22:28:00')]) assert.doesNotMatch(effAt({ dcEfTab: tab }, n), /dc\.ef\.|dc\.kpi\.|undefined|NaN|\[object/)
  assert.match(textOf(effAt({}, now)), /^لا نتيجة كفاءة في آخر 24 س · PUE 1\.\d\d خلال آخر 60 دقيقة عادي PUE، آخر 60 دقيقة/)
  assert.match(textOf(effAt({ dcEfTab: 'rules' }, now)), /انحراف PUE .* لا نتائج .* تكرار تشغيل المبردات وإيقافها/)
})

test('Rack changes: the three DCIM changes, one verdict each, and the elevation', () => {
  const { rcAt, window } = overview('demo')
  const txt = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  const first = rcAt({})
  assert.equal((first.match(/class="dcRcCb"/g) || []).length, 3)
  assert.match(txt(first), /RK-DC-H2-E15 · Data Hall 2 East/)
  const add = txt(rcAt({ dcRcSel: 'DC-1041' }))
  assert.match(add, /Cooling: RK-DC-H2-E15 in rack inlet alarm and Data Hall 2 East in thermal alarm, review before adding load/)
  assert.match(add, /0 kW of 350 kW design/)
  assert.match(add, /7 before, 5 after/)
  assert.match(add, /U1 to U2, U37 to U39/)
  assert.match(add, /Designed, shown as an example/)
  const rem = txt(rcAt({ dcRcSel: 'DC-1042' }))
  assert.match(rem, /Removal: 0\.8 kW less on the rack and the row; positions freed/)
  assert.match(rem, /7 before, 9 after/)
  assert.match(rem, /U1 to U2, U17 to U18, U35 to U39/)
  const mv = txt(rcAt({ dcRcSel: 'DC-1043' }))
  assert.match(mv, /Moved inside the rack: power and heat unchanged/)
  assert.match(mv, /7 before, 7 after/)
  assert.match(mv, /Free after the change: U1 to U2, U9 to U10, U35 to U36, U39/)
  const html = rcAt({ dcRcSel: 'DC-1041' })
  assert.equal((html.match(/data-state="new"/g) || []).length >= 1, true)
  assert.match(rcAt({ dcRcSel: 'DC-1042' }), /data-state="removed"/)
  assert.match(rcAt({ dcRcSel: 'DC-1043' }), /data-state="movedTo"/)
  assert.match(rcAt({ dcRcSel: 'DC-1043' }), /data-state="movedFrom"/)
  assert.ok(window.EKO_PLUGIN_ACTS.dcRcSel, 'the change cards are buttons with an act')
})

test('Rack changes: Arabic has every word, no raw keys, no NaN', () => {
  const { rcAt } = overview('demo', 'ar')
  for (const id of ['DC-1041', 'DC-1042', 'DC-1043']) {
    const h = rcAt({ dcRcSel: id })
    const t = h.replace(/<[^>]+>/g, ' ')
    assert.doesNotMatch(t, /dc\.rc\.|NaN|undefined/)
    assert.match(t, /[؀-ۿ]/)
  }
})

test('Data health: status line, five tiles and the five tabs', () => {
  const { dhAt, window } = overview('demo')
  const txt = h => h.replace(/<[^>]+>/g, ' ').replace(/[⁦-⁩]/g, '').replace(/\s+/g, ' ')
  const first = dhAt({})
  const f = txt(first)
  assert.match(f, /Medium 99\.96% of points online; 1 source needs attention/)
  assert.match(f, /POINTS ONLINE 99\.96% 2,422 of 2,423 points/)
  assert.match(f, /STALE 1 no data within 3 times the interval RK-DC-H2-B12 ›/)
  assert.match(f, /OFFLINE 0/)
  assert.match(f, /FLATLINED · OUT OF RANGE 0 · 0/)
  assert.match(f, /NEVER ONLINE 0/)
  assert.match(f, /Rack sensors \(demo engine; DCIM in production\) RK-DC-H2-B12 › Degraded 1 min of 1 99\.95%/)
  assert.match(f, /BMS \(demo feed\) Demo feed 2 min of 5 100%/)
  assert.match(f, /CAFM \(demo feed\) Demo feed 6 min of 15 no points \(work orders\)/)
  assert.doesNotMatch(f, /Forecast|J2/, 'no forecast row and no internal team code on this site')
  assert.equal((first.match(/class="pftab"/g) || []).length, 5)
  assert.match(first, /data-hall="H2W" data-row="B"/, 'the stale link opens the rack on Thermal')
  assert.equal((first.match(/class="dcDhLog"><i/g) || []).length, 4)
  assert.match(first.split('data-src="rack"')[1].split('</tr>')[0], /<i data-b="amber"><\/i><\/span>/, 'the degraded source marks its latest hour')
  const src = txt(dhAt({ dcDhTab: 'src' }))
  assert.match(src, /BMS Points \d\d:\d\d 128 5 min EPMS Points \d\d:\d\d 135 1 min Rack sensors Points \d\d:\d\d 2,160 1 min DCIM Records \d\d:\d\d 360 15 min CAFM Records \d\d:\d\d 8 15 min/)
  assert.match(txt(dhAt({ dcDhTab: 'slots' })), /Building management system chillers, roof fans, supply air Not connected in this demo/)
  assert.doesNotMatch(txt(dhAt({ dcDhTab: 'slots' })), /Siemens|Schneider|Honeywell|Johnson/)
  const hall = txt(dhAt({ dcDhTab: 'hall' }))
  assert.match(hall, /Data Hall 1 West FIN-01 540 \/ 540 Data Hall 1 East FIN-01 540 \/ 540 Data Hall 2 West FIN-01 540 \/ 539 Data Hall 2 East FIN-01 540 \/ 540/)
  popStub(window)
  const hp = pops(dhAt({ dcDhTab: 'hall' })).join(' ')
  assert.match(hp, /confirmed with the FIN platform team at design/)
  assert.doesNotMatch(hp, /J2/)
  assert.match(hp, /Source: Rack sensors \(demo engine; DCIM in production\), through FIN-01\. Read: \d\d:\d\d:\d\d, every 60 s\./)
  const ip = pops(dhAt({}))
  assert.match(ip[ip.length - 1], /Bands: green 75% and over, amber 50 to 74%, red under 50%.*Source: site configuration, not a reading.*Demo data\./)
  assert.ok(ip.every(p => /Demo data\.$/.test(p)), 'every popover ends with the demo line')
  assert.ok(window.EKO_PLUGIN_ACTS.dcDhTab && window.EKO_PLUGIN_ACTS.dcDhRack)
})

test('Data health: changes since the shift start, newest first', () => {
  const { dhAt } = overview('demo')
  const d = new Date(); d.setHours(13, 23, 0, 0)
  const html = dhAt({ dcDhTab: 'chg' }, () => d.getTime()), t = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  assert.match(t, /Changes since 06:00/)
  const rows = [...html.matchAll(/<time class="dcDhN">([^<]+)<\/time><span class="dcDhSrc">([^<]+)<\/span><span>([^<]+)<\/span>/g)].map(m => m.slice(1))
  const times = rows.map(r => r[0]), sorted = times.slice().sort().reverse()
  assert.deepEqual(times, sorted)
  const own = rows.filter(r => r[1] !== 'CAFM' || !/opened/.test(r[2]))
  assert.deepEqual(own.map(r => r.join(' ')), ['08:20 DCIM Strip record added for RK-DC-H1-B10', '07:35 CAFM Asset ACU-DC-GF-01 filter record updated', '07:10 BMS Point SA-H2E renamed in the BMS, the old name retired',
    '06:42 DCIM RK-DC-H1-E24 moved from Row D to Row E, Data Hall 1 East', '06:15 DCIM RK-DC-H2-C29 added to Row C, Data Hall 2 West'])
  const e = new Date(); e.setHours(6, 5, 0, 0)
  assert.match(dhAt({ dcDhTab: 'chg' }, () => e.getTime()).replace(/<[^>]+>/g, ' '), /No changes since 06:00/)
})

test('Data health: the counts follow the stale sensors, and 100 is never shown while one is missing', () => {
  const { dhAt, data } = overview('demo')
  const racks = data.dataCentre.thermal.halls.flatMap(h => h.rows.flatMap(r => r.racks))
  const txt = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  racks.forEach(r => { delete r.stale })
  const ok = dhAt({})
  assert.match(txt(ok), /100% of points online; every source reporting/)
  assert.doesNotMatch(txt(ok), /Medium/)
  assert.doesNotMatch(ok, /class="dcAction dcDhBn"/)
  racks[0].stale = true; racks[1].stale = true
  const two = txt(dhAt({}))
  assert.match(two, /99\.92% of points online; 1 source needs attention/)
  assert.match(two, /POINTS ONLINE 99\.92% 2,421 of 2,423 points/)
  assert.match(two, /STALE 2/)
  assert.match(dhAt({ dcDhTab: 'hall' }).replace(/<[^>]+>/g, ' '), /540 \/ 538/)
})

test('Data health: Arabic has every word, no raw keys, no NaN', () => {
  const { dhAt } = overview('demo', 'ar')
  for (const tab of ['int', 'src', 'chg', 'slots', 'hall']) {
    const h = dhAt({ dcDhTab: tab }), t = h.replace(/<[^>]+>/g, ' ')
    assert.doesNotMatch(t, /dc\.dh\.|NaN|undefined/)
    assert.match(t, /[\u0600-\u06FF]/)
  }
  assert.match(dhAt({}).replace(/<[^>]+>/g, ' '), /متوسطة/)
})

const coText = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

test('Correlation: banner names the chiller trip, and the page has the seven marks in time order', () => {
  const { coAt, window, data } = overview('demo')
  const html = coAt({}), txt = coText(html), U = window.EKO_DC_UI
  const trip = data.alarms.find(a => /^CH-/.test(a.asset) && a.kind === 'tripped')
  assert.match(txt, new RegExp('Chiller trip at ' + U.hhmm(U.raisedMs(trip)) + '; 7 alarm marks over the last 8 hours'))
  assert.match(txt, /IT load, power path, cooling and heat on one time axis/)
  const tags = [...html.matchAll(/class="dcCoTag"[^>]*data-k="(\w+)"/g)].map(m => m[1])
  assert.deepEqual(tags, ['dip', 'flood', 'fan', 'trip', 'row', 'sa', 'flood'])
  assert.match(txt, /UTIL-01 lost, cleared/); assert.match(txt, /Flood, 20 in 10 min/); assert.match(txt, /Flood, 17 in 10 min/)
  assert.match(txt, /FAN-DC-RF-07/); assert.match(txt, /CH-DC-GF-03 trip/); assert.match(txt, /Row E first inlet alarm/); assert.match(txt, /SA-H2E/)
  assert.match(html, /class="dcAction"[^>]*data-act="openAsset" data-asset="CH-DC-GF-03"/)   // the banner opens the tripped chiller
  for (const l of ['UPS output', 'Power path', 'Cooling', 'Heat']) assert.ok(txt.includes(l), l)
  assert.equal((html.match(/class="dcCoLane"/g) || []).length, 4)
})

test('Correlation: readouts at the last minute, the 26% share, and the heat lane ends on the live values', () => {
  const { coAt, window, E } = overview('demo')
  const txt = coText(coAt({}))
  assert.match(txt, /At \d\d:\d\d/)
  assert.match(txt, /UPS output 2,\d{3} kW/)
  assert.match(txt, /Power path 3,\d{3} kW incomer · \d{3} kW mechanical board incl\. lighting \(2[5-7]%\)/)
  assert.match(txt, /Cooling \d{3} kW · 4 running/)
  const S = window.EKO_DC_CO.series(E, 8), n = S.ts.length - 1, f = window.EKO_DC_CO.focus(E)
  const top = Math.max(...f.racks.filter(k => !k.stale).map(k => k.inletC))
  assert.match(txt, /Heat supply air 2\d\.\d °C · row E 3\d\.\d °C/)
  assert.equal(S.ts.length, 480)
  assert.ok(Math.abs(S.sa[n] - f.supplyC) < 0.2 && Math.abs(S.row[n] - top) < 0.2)
  assert.ok(Math.abs(S.mech[n] / S.inc[n] - 0.26) < 0.01)
})

test('Correlation: the heat lane is the hall and row of the worst inlet alarm', () => {
  const { window, E } = overview('demo')
  const f = window.EKO_DC_CO.focus(E)
  assert.equal(f.hall, 'H2E'); assert.equal(f.row, 'E')
})

test('Correlation: the utility dip is a gap on the incomer, and a minute inside it reads "on generators"', () => {
  const { coAt, window, E } = overview('demo')
  const S = window.EKO_DC_CO.series(E, 8)
  assert.ok(S.gap && S.gap[0] < S.gap[1])
  const i = S.ts.findIndex(t => t >= S.gap[0] + 60000)
  assert.ok(i > 0 && S.ts[i] < S.gap[1])
  assert.equal(S.inc[i], 0)
  assert.ok(S.it[i] > 0)                                        // the IT load carries on
  const html = coAt({ dcCoCur: S.ts[i] }), txt = coText(html)
  assert.match(txt, /Power path .*generators/i)
  assert.doesNotMatch(txt, /NaN|undefined/)
  assert.match(html, /class="dcCoGap"/)
  const o = window.EKO_DC_CO.readouts(E, S, S.ts.length - 1)
  assert.match(o.pw, /incomer/)
})

test('Correlation: 24 h period keeps the same marks and shows the day on the first label', () => {
  const { coAt, window, E } = overview('demo')
  const html = coAt({ dcCoP: '24h' }), txt = coText(html)
  assert.match(txt, /7 alarm marks over the last 24 hours/)
  assert.equal(window.EKO_DC_CO.series(E, 24).ts.length, 1440)
  assert.equal((html.match(/class="dcCoTag"/g) || []).length, 7)
})

test('Correlation: a pinned minute shows its readings and the way back, the last minute does not', () => {
  const { coAt, window, E } = overview('demo')
  const S = window.EKO_DC_CO.series(E, 8), at = S.ts[S.ts.length - 100]
  const pinned = coAt({ dcCoCur: at }), live = coAt({})
  assert.match(pinned, /data-act="dcCoCur"/); assert.match(coText(pinned), /Back to the last minute/)
  assert.doesNotMatch(live, /data-act="dcCoCur"/)
  assert.match(coText(pinned), new RegExp('At ' + window.EKO_DC_UI.hhmm(at)))
  const last = coAt({ dcCoCur: S.ts[S.ts.length - 1] })
  assert.doesNotMatch(last, /data-act="dcCoCur"/)
})

test('Correlation: the What happened button hands over the chart window', () => {
  const { coAt, window, E } = overview('demo')
  const html = coAt({}), S = window.EKO_DC_CO.series(E, 8)
  assert.match(html, /data-act="dcWhOpen"[^>]*data-from="corr"/)
  assert.ok(html.includes('data-wf="' + S.ts[0] + '"') && html.includes('data-wt="' + S.ts[S.ts.length - 1] + '"'))
})

test('Correlation: popovers say what the lane is and where the figure is read from; no maker names', () => {
  const { coAt, window } = overview('demo')
  popStub(window)
  const html = coAt({}), p = pops(html).join(' || ')
  assert.ok(pops(html).length >= 5)
  assert.match(p, /UPS|power path/i); assert.match(p, /chiller/i)
  assert.doesNotMatch(p + coText(html), /J2|Schneider|Siemens|ABB|Vertiv|Eaton|Carrier|Trane|dc\.co\.|NaN|undefined/)
})

test('Correlation: Live mode with no alarms still draws, with the all-clear banner and no marks', () => {
  const { coAt } = overview('live')
  const html = coAt({}), txt = coText(html)
  assert.doesNotMatch(txt, /NaN|undefined|dc\.co\./)
  assert.doesNotMatch(html, /class="dcCoTag"[^>]*data-k="(trip|fan|row|sa)"/)
})

test('Correlation: Arabic has every word, no raw keys, no NaN', () => {
  const { coAt } = overview('demo', 'ar')
  for (const st of [{}, { dcCoP: '24h' }]) {
    const html = coAt(st), t = coText(html)
    assert.doesNotMatch(t, /dc\.co\.|NaN|undefined/)
    assert.match(t, /[\u0600-\u06FF]/)
    assert.match(html, /dir="rtl"/)
  }
})

test('KPIs: Room / POD shows on every tab but Energy and water, and the Correlation button opens Correlation', () => {
  const { kpiAt } = overview('demo')
  for (const tab of ['energy', 'thermal', 'util']) assert.match(kpiAt({ dcKpTab: tab }), /data-chg="dcKpRoom"/, tab)
  assert.doesNotMatch(kpiAt({ dcKpTab: 'water' }), /data-chg="dcKpRoom"/)
  const html = kpiAt({})
  assert.match(html, /<button type="button" class="btnG btnSm" data-act="dcKpCorr">Correlation<\/button>/)
})

const ptText = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
const USES = ['triage', 'what', 'power', 'thermal', 'cdu', 'capacity', 'eff', 'kpi', 'cfd']

test('Points used: the four tiles, and no switch or commercial wording on the page', () => {
  const { ptAt } = overview('demo')
  const html = ptAt({}), txt = ptText(html)
  assert.match(txt, /^Points used Points already in the BMS or EPMS are read once, through FIN\. EKO adds no sensors\./)
  assert.match(txt, /Points read by EKO 2,331 Shared points counted once/)
  assert.match(txt, /By source system DCIM 2,160 BMS 50 EPMS 121 FIN rules add no points/)
  assert.match(txt, /Raw or aggregate Raw 2,292 Aggregate 39 Aggregates: totals the BMS or EPMS keeps/)
  assert.match(txt, /Read, not counted as points 6 record kinds Alarms, CAFM, rack register/)
  assert.doesNotMatch(txt, /Count derived|Commercial setting|to be decided/i)
  assert.equal((html.match(/class="dcTile dcPtTile"/g) || []).length, 4)
})

test('Points used: the table by use case, and the total row is the site total', () => {
  const { ptAt } = overview('demo')
  const html = ptAt({}), rows = Object.fromEntries([...html.matchAll(/<tr class="dcPtUr" data-use="(\w+)"[\s\S]*?<\/tr>/g)].map(m => [m[1], ptText(m[0])]))
  assert.deepEqual(Object.keys(rows), USES)
  assert.match(rows.triage, /Alarm Center 1,523 1,523 DCIM 1,440 · BMS 36 · EPMS 47 Raw 1,517 · Aggregate 6 \+ FIN rule, CAFM records 60 s, 5 min What happened, Power chain, Thermal, Capacity, Efficiency, KPIs, CFD study/)
  assert.match(rows.what, /What happened 430 21 DCIM 360 · BMS 30 · EPMS 40/)
  assert.match(rows.power, /Power chain 848 774 DCIM 720 · BMS 7 · EPMS 121 Raw 815 · Aggregate 33/)
  assert.match(rows.thermal, /Thermal 2,214 13 DCIM 2,160 · BMS 50 · EPMS 4/)
  assert.match(rows.capacity, /Capacity 742 0 /); assert.match(rows.eff, /Efficiency 1,141 0 /); assert.match(rows.kpi, /KPIs 1,085 0 .* 60 s /); assert.match(rows.cfd, /CFD study Data Hall 2 East 271 0 DCIM 270 · BMS 1/)
  assert.match(rows.cdu, /Liquid cooling \(CDU\) illustrative 47 Not in the site total DCIM 8 · BMS 39/)
  const tot = ptText(html.match(/<tr class="dcPtTot">[\s\S]*?<\/tr>/)[0])
  assert.match(tot, /Site total Shared points counted once 8,254 2,331 5,923 points shared with a use case above, counted there/)   // the new column is the site total tile; needed less new is what is shared
  const need = [...html.matchAll(/data-c="need">([\d,]+)</g)].map(m => +m[1].replace(/,/g, '')), here = [...html.matchAll(/data-c="here"[^>]*>(?:<b>)?([\d,]+)</g)].map(m => +m[1].replace(/,/g, ''))
  assert.equal(here[here.length - 1], 2331)
  assert.match(tot, new RegExp((need[need.length - 1] - 2331).toLocaleString('en-US') + ' points shared with a use case above, counted there'))
})

test('Points used: By hall adds up to the site total; the illustrative pod is apart and not in it', () => {
  const { ptAt } = overview('demo')
  const html = ptAt({}), hall = ptText(html.match(/<div class="alcard dcCard dcPtHalls">[\s\S]*?<\/ul>/)[0])
  assert.match(hall, /By hall Data Hall 1 West 541 Data Hall 1 East 541 Data Hall 2 West 541 Data Hall 2 East 541 Shared plant 167/)
  assert.equal(541 * 4 + 167, 2331)
  assert.match(ptText(html), /AI pod \(illustrative\): 47 points, not in the site total/)
})

test('Points used: a use case opens its point list under the row, with the units each point sits on', () => {
  const { ptAt } = overview('demo')
  const closed = ptAt({}), open = ptAt({ dcPtOpen: 'thermal' })
  assert.doesNotMatch(closed, /class="dcPtDet"/)
  assert.match(open, /class="dcPtUr" data-use="thermal" data-open="1"/); assert.match(open, /aria-expanded="true"/)
  const det = ptText(open.match(/<tr class="dcPtDet">[\s\S]*?<\/table>\s*<p[\s\S]*?<\/p>/)[0])
  assert.match(det, /Rack front inlet, top 360 × racks 360 DCIM Raw 60 s F4-008/)
  assert.match(det, /Rack power strip kW, A and B 360 × racks × 2 720 DCIM Raw 60 s F3-050, F6-027/)
  assert.match(det, /Chiller run, standby or trip state 6 × chillers 6 BMS Raw 5 min F4-024/)
  assert.match(det, /Condenser approach, from the chiller controller 6 × chillers 6 BMS Aggregate/)
  assert.match(det, /Roof fan run status 20 × roof fans 20 BMS Raw 5 min F4-041/)
  assert.match(det, /Mechanical board feeder kW 4 × board feeders 4 EPMS/)
  assert.match(det, /\+ records: FIN alarm records/)
  assert.doesNotMatch(ptAt({ dcPtOpen: 'nonsense' }), /class="dcPtDet"/)
  const cfd = ptText(ptAt({ dcPtOpen: 'cfd' }))
  assert.match(cfd, /360 racks|90 × racks/)                                       // the CFD study counts one hall's racks only
})

test('Points used: one chiller fewer takes the chiller points out of each use case that reads them', () => {
  const { ptAt, data, window, E } = overview('demo')
  const R0 = window.EKO_DC_PT.count(E), by0 = Object.fromEntries(R0.uses.map(x => [x.u.id, [x.need, x.here]]))
  data.dataCentre.redundancy.find(x => x.id === 'chillers').assets.pop()
  const R1 = window.EKO_DC_PT.count(E), d = Object.fromEntries(R1.uses.map(x => [x.u.id, [by0[x.u.id][0] - x.need, by0[x.u.id][1] - x.here]]))
  assert.deepEqual([d.triage, d.what, d.power, d.thermal, d.capacity, d.eff, d.kpi, d.cfd], [[2, 2], [1, 0], [1, 0], [4, 2], [1, 0], [1, 0], [0, 0], [0, 0]])
  assert.equal(R0.bySrc.BMS - R1.bySrc.BMS, 4); assert.equal(R0.total - R1.total, 4)
  assert.match(ptText(ptAt({})), /Points read by EKO 2,327 /)
})

test('Points used: the page popover keeps the space after "table." and the body has no footer line', () => {
  const { ptAt, window } = overview('demo')
  popStub(window)
  const html = ptAt({}), p = pops(html).join(' || ')
  assert.match(p, /top of the table\. Alarm and status records/)
  assert.match(p, /Data Centre X traceability matrix \(v2\)/)
  assert.match(p, /Derived values are not counted \(licence decision open\)/)
  assert.match(p, /FIN alarm records, raised by FIN rules on the points above \(FIN rule\)/)
  assert.doesNotMatch(ptText(html), /From the Data Centre X traceability matrix/)
})

test('Points used: no banned wording, no maker names, no NaN, in English and Arabic with every list open', () => {
  const BANNED = [/\bcompliant\b/i, /\bcertified\b/i, /real time/i, /\bfirst\b/i, /\bonly\b/i, /\bunique\b/i, /siemens|desigo|sentron|vertiv|schneider|eaton|nvidia|khazna|\bJ2\b/i, /\bprice|\bAED\b|\bcost\b/i,
    /الوقت الحقيقي|الوقت الفعلي/, /الوحيد|فريد من نوعه/, /درهم|سعر|تكلفة/, /[–—!]/, /NaN|undefined|dc\.pt\./]
  for (const lang of ['en', 'ar']) {
    const { ptAt, window } = overview('demo', lang)
    popStub(window)
    for (const open of [null, ...USES]) {
      const html = ptAt({ dcPtOpen: open }), txt = ptText(html) + ' ' + pops(html).join(' ')
      for (const re of BANNED) assert.doesNotMatch(txt, re, lang + ' ' + open)
    }
    if (lang === 'ar') assert.match(ptText(ptAt({})), /النقاط المستخدمة/)
  }
})

test('Points used: Live mode with no plant data says Not configured, like the other Data Centre pages', () => {
  const { ptAt } = overview('live')
  assert.match(ptText(ptAt({})), /Not configured/)
})

const cdText = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
const cduChips = html => Object.fromEntries([...html.matchAll(/<button type="button" class="dcCduChip" data-chip="(\w+)" data-st="(\w+)"[\s\S]*?<\/button>/g)].map(m => [m[1], { st: m[2], text: cdText(m[0]) }]))
const cduTiles = html => Object.fromEntries([...html.matchAll(/<div class="dcTile dcCduTile" data-k="(\w+)">[\s\S]*?<\/p><\/div>/g)].map(m => [m[1], cdText(m[0])]))

test('Demo: Liquid cooling puts the Alarm rules button in the title row of its card, and the four Loop health tabs in the title row beside the title', () => {
  const { cduAt } = overview('demo')
  const html = cduAt({})
  assert.match(html, /<div class="alcard dcCard dcCduD" data-zone="D"><div class="dcH"><span class="alcardt"(?: data-dashboard-kpi-label)?>[^<]*<\/span>[\s\S]*?<button type="button" class="btnG btnSm dcCduRulesB"[^>]*>Alarm rules \(26\)<\/button><\/div>/)
  assert.match(html, /<div class="alcard dcCard dcCduE" data-zone="E" data-tab="trends"><div class="dcH"><span class="alcardt"(?: data-dashboard-kpi-label)?>Loop health<\/span><div class="pftabs dcTabs" role="tablist"[^>]*>(<button[^>]*>[^<]*<\/button>){4}<\/div><\/div>/)
})

test('Demo: Liquid cooling draws the Loop health chart at the width of its box, so the figures keep their size', () => {
  const { cduAt } = overview('demo')
  assert.match(cduAt({}), /class="dcKpSvg dcCduSvg" viewBox="0 0 880 170"/)
  assert.match(cduAt({ dcCduCw: 1090 }), /class="dcKpSvg dcCduSvg" viewBox="0 0 1090 170"/)
})

test('Points used: the use case row buttons keep their own position, so the shared pointer area does not cover the other rows', () => {
  const css = fs.readFileSync(fileURLToPath(new URL('../static/dashboard/modules/datacentre/module.css', import.meta.url)), 'utf8')
  assert.match(css, /\.dcPtUb\{ all:unset;/)
  assert.match(css, /\.dcPtUb\{ position:relative \}/)
  assert.ok(css.indexOf('.dcPtUb{ position:relative }') > css.indexOf('.dcPtUb{ all:unset;'), 'position comes after all:unset')
})

test('Demo: the Capacity plan is drawn from the site model, as the demo draws it: rooms, chillers, generator sets, PDUs and racks at their places', () => {
  const { capAt } = overview('demo')
  const small = capAt({}), big = capAt({ dcCpMax: true })
  assert.match(small, /<svg class="dcCpPlanSvg dcCpGeo" viewBox="0 0 380 \d+"/)
  assert.equal((small.match(/class="dcCpBlk0" data-kind="cool"/g) || []).length, 6, 'six chillers')
  assert.equal((small.match(/class="dcCpBlk0" data-kind="gen"/g) || []).length, 12, 'twelve generator sets')
  assert.equal((small.match(/class="dcCpPdu"/g) || []).length, 8, 'a PDU for each feed of each hall')
  assert.equal((small.match(/<g class="dcCpBlk">/g) || []).length, 2, 'two electrical rooms')
  const w = svg => +/class="dcCpRk"[^>]* width="([\d.]+)"/.exec(svg)[1]
  const bigSvg = /<div class="dcCpMaxP">([\s\S]*?)<\/svg>/.exec(big)[1]
  assert.ok(w(small) < 6, 'on the small plan a rack keeps its own size')
  assert.ok(w(bigSvg) > 8, 'on the large plan the racks of a hall spread into cells across its width')
})

// the make-up tank filled three times this week: the state that raises the fill alarm
const cduFills = o => { Object.assign(o.data.dataCentre.cdu, { fillsAgoH: [140, 83.3, 51.6] }); return o }

test('Liquid cooling (CDU): the seven chips, six tiles and no alarm: the pump changeover is overdue, as in the demo', () => {
  const { cduAt, window } = overview('demo')
  popStub(window)
  const html = cduAt({}), chips = cduChips(html), tiles = cduTiles(html)
  assert.deepEqual(Object.keys(chips), ['cool', 'red', 'leak', 'fac', 'loop', 'dew', 'due'])
  assert.deepEqual(Object.values(chips).map(c => c.st), ['normal', 'normal', 'normal', 'normal', 'normal', 'normal', 'attention'])
  assert.match(chips.cool.text, /Cooling Normal 42\.0 °C, 1\.28 L\/min per kW/)
  assert.match(chips.red.text, /Redundancy Normal N\+1 held: pumps, CDUs, feeds A and B/)
  assert.match(chips.leak.text, /Leak, level Normal No leak; tank 82 %; fills normal/)
  assert.match(chips.fac.text, /38\.0 °C, 1,180 L\/min, valve 48 %/)
  assert.match(chips.loop.text, /Approach \+0\.6 K on baseline; filter 47 %; sample in limits/)
  assert.match(chips.dew.text, /27\.9 K above room dew point/)
  assert.match(chips.due.text, /Attention Pump changeover overdue/)
  assert.match(html, /No active alarm on this pod/)
  assert.match(tiles.sup, /TCS supply\s+42\.0 °C Setpoint 42 °C · alarm above 44 °C/)
  assert.match(tiles.ret, /Return and ΔT\s+52\.0 °C Calculated · ΔT 10\.0 K/)
  assert.match(tiles.flow, /Flow\s+1,224 L\/min Calculated · 1\.28 L\/min per kW · minimum 1,120 L\/min/)
  assert.match(tiles.dp, /Differential pressure\s+1\.2 bar Setpoint 1\.2 bar · alarm below 0\.8 bar/)
  assert.match(tiles.app, /Approach\s+4\.0 K Calculated · Baseline 3\.4 K at 90 to 100 % load/)
  assert.match(tiles.heat, /Heat to liquid\s+816 kW Calculated · 85 % of 960 kW IT · headroom 184 kW/)
})

test('Liquid cooling (CDU): the alarms panel lists one row for fills above baseline, from an EKO rule, and the control state', () => {
  const { cduAt, window } = cduFills(overview('demo'))
  popStub(window)
  const html = cduAt({}), al = html.match(/<ul class="dcCduAl">[\s\S]*?<\/ul>/)[0]
  assert.equal((al.match(/<li class="dcCduAr"/g) || []).length, 1)
  assert.match(al, /data-al="A19" data-p="medium"/)
  assert.match(cdText(al), /Medium Fill events above baseline EKO rule · \d+ \w+ \d\d:\d\d, \d+ (d \d+ h|h \d+ min|min)/)
  const ctl = cdText(html.match(/<dl class="dcCduKv">[\s\S]*?<\/dl>/)[0])
  assert.match(ctl, /Pumps Differential pressure control, setpoint 1\.2 bar/)
  assert.match(ctl, /Facility valve On TCS supply temperature, setpoint 42 °C/)
  assert.match(ctl, /Dew point override Off/)
  assert.match(ctl, /Group lead CDU-AI-01 duty; CDU-AI-02 standby, ready/)
  assert.match(ctl, /Pump redundancy N\+1 held \(2 available, 1 running\)/)
  assert.match(ctl, /CDU redundancy N\+1 held \(2 available, 1 running\)/)
  assert.match(ctl, /Power feeds A and B healthy/)
})

test('Liquid cooling (CDU): the calculated values follow the formulas and balance within 2 %', () => {
  const { E, window } = cduFills(overview('demo')), D = window.EKO_DC_CDU, v = D.V(E), c = D.calc(E, v)
  assert.ok(Math.abs(c.C01 - 4) < 1e-9 && Math.abs(c.C02 - 10) < 1e-9)
  assert.ok(Math.abs(c.C03 - 1224 / 960) < 1e-9)
  assert.ok(Math.abs(c.C04 - 1224 / 60 * 1.015 * 3.94 * 10) < 1e-6)
  assert.ok(Math.abs(c.C05 - 85) < 0.2, String(c.C05))
  assert.ok(Math.abs(c.C06 - (1000 - c.C04)) < 1e-6)
  assert.ok(c.C08 > 25 && c.C08 < 30)
  assert.equal(c.C09, 'held'); assert.equal(c.C10, 'held')
  assert.ok(Math.abs(c.C11 - 46.667) < 0.01)
  assert.equal(c.C15.wk, 3); assert.equal(c.C17, 13)
  assert.equal(c.band.lo, 90)
  assert.ok(Math.abs(c.C16.app - 0.6) < 1e-9)
})

test('Liquid cooling (CDU): conditions raise their rules, with the right priority, and the chips follow', () => {
  const { cduAt, data, window } = cduFills(overview('demo')), X = data.dataCentre.cdu, keep = JSON.stringify(X)
  const reset = () => { Object.assign(X, JSON.parse(keep)) }
  const rows = html => [...html.matchAll(/data-al="(A\d\d)" data-p="(\w+)"/g)].map(m => m[1] + ':' + m[2])
  X.tank.levelPct = 30
  assert.ok(rows(cduAt({})).includes('A18:high')); assert.equal(cduChips(cduAt({})).leak.st, 'alarm')
  X.tank.levelPct = 8
  assert.ok(rows(cduAt({})).includes('A18:critical'))
  reset()
  X.pumps[0].fault = true; X.pumps[0].run = false
  assert.ok(rows(cduAt({})).includes('A11:high'))
  X.pumps[1].fault = true
  const r = rows(cduAt({}))
  assert.ok(r.includes('A11:high') && r.includes('A12:high'), r.join())
  assert.match(cduChips(cduAt({})).red.text, /Pumps No spare; CDUs N\+1 held/)
  reset()
  X.pumps[0].fault = true; X.pumps[0].run = true; X.pumps[1].fault = true
  assert.ok(rows(cduAt({})).includes('A11:critical'))
  reset()
  X.secondary.supplyC = 46
  assert.ok(rows(cduAt({})).includes('A05:critical')); assert.equal(cduChips(cduAt({})).cool.st, 'alarm')
  reset()
  X.leak.zones[1].state = 'Critical'
  assert.ok(rows(cduAt({})).includes('A01:critical')); assert.match(cduChips(cduAt({})).leak.text, /Leak LD-AI-Z2 Critical/)
  reset()
  X.comms = 'Lost'
  assert.ok(Object.values(cduChips(cduAt({}))).every(c => c.st === 'nodata'))
  reset()
  assert.equal(rows(cduAt({})).join(), 'A19:medium')
  void window
})

test('Liquid cooling (CDU): the loop drawing has the dry coolers, facility water, two CDUs, the manifold and eight racks', () => {
  const { cduAt } = overview('demo'), html = cduAt({})
  const boxes = [...html.matchAll(/data-box="([^"]+)"/g)].map(m => m[1])
  assert.deepEqual(boxes, ['DRY-AI', 'FWL-AI', 'CDU-AI-01', 'CDU-AI-02', 'MAN-AI-01', ...Array.from({ length: 8 }, (_, i) => 'RK-AI-0' + (i + 1))])
  const duty = cdText(html.match(/data-box="CDU-AI-01"[\s\S]*?<\/div>/)[0]), sb = cdText(html.match(/data-box="CDU-AI-02"[\s\S]*?<\/div>/)[0])
  assert.match(duty, /Plate heat exchanger Pumps 1 of 2 · 70 % Filter ΔP 0\.12 bar Leak none Duty, running/)
  assert.match(sb, /Leak none Standby, ready/)
  assert.match(cdText(html.match(/data-box="RK-AI-01"[\s\S]*?<\/div>/)[0]), /120 kW · 153 L\/min/)
  assert.ok((html.match(/dcCduSup/g) || []).length >= 13 && (html.match(/dcCduRet/g) || []).length >= 13)
  assert.match(html, /dir="ltr"><svg class="dcCduLn"/)
})

test('Liquid cooling (CDU): the trend chart changes with the metric and the range and ends on the value now', () => {
  const { cduAt } = cduFills(overview('demo'))
  const label = h => cdText(h.match(/<svg class="dcKpSvg dcCduSvg"[\s\S]*?<\/svg>/)[0])
  const app = cduAt({ dcCduMetric: 'app', dcCduRange: '24' })
  assert.match(label(app), /Baseline 3\.4 K/); assert.match(label(app), /24 h/); assert.match(label(app), /\b4\.0\b/)
  assert.match(label(cduAt({ dcCduMetric: 'fil', dcCduRange: '7' })), /Alarm 0\.2 bar[\s\S]*0\.12/)
  assert.match(label(cduAt({ dcCduMetric: 'fkw', dcCduRange: '30' })), /OCP 1\.25[\s\S]*1\.28/)
  assert.match(label(cduAt({ dcCduMetric: 'dew', dcCduRange: '24' })), /Supply 42\.0[\s\S]*Dew point 14\.1/)
  const fill = cduAt({ dcCduMetric: 'fill', dcCduRange: '7' })
  assert.equal((fill.match(/class="dcCduBar"/g) || []).length, 3)
  assert.doesNotMatch(cduAt({ dcCduMetric: 'fill', dcCduRange: '24' }), /class="dcCduBar"/)
  assert.match(cdText(cduAt({ dcCduMetric: 'fill', dcCduRange: '24' })), /No fill pump start in the last 24 h/)
  assert.match(cduAt({ dcCduMetric: 'fill', dcCduRange: '30' }), /class="dcCduBar"/)
  assert.match(cduAt({ dcCduMetric: 'nonsense', dcCduRange: '99' }), /data-act="dcCduMetric" data-v="app" aria-pressed="true"/)
  assert.match(cduAt({}), /aria-pressed="true">24.h</)
})

test('Liquid cooling (CDU): the popovers give the source, the interval and the formula, and nothing is raw', () => {
  const { cduAt, window } = overview('demo')
  popStub(window)
  const p = pops(cduAt({})).join(' || ').replace(/ /g, ' ')
  assert.match(p, /Source: CDU controller via Modbus TCP into FIN/)
  assert.match(p, /Source: calculated by EKO from P01, P08/)
  assert.match(p, /Interval: every 60 s, stale after 3 missed; last update \d\d:\d\d:\d\d/)
  assert.match(p, /Formula C04: heat to liquid = P07 ÷ 60 × density × specific heat × ΔT = 1,224 ÷ 60 × 1\.015 × 3\.94 × 10\.0 = 815\.8 kW\. C05: 85\.0 % of 960 kW IT\. C06: headroom = 1,000 kW rated after losing the largest CDU minus 815\.8 kW = 184 kW/)
  assert.match(p, /Where the data comes from: CDU controller/)
  assert.doesNotMatch(p, /\*\*|NaN|undefined|dc\.cdu\./)
})

test('Liquid cooling (CDU): no banned wording, no maker names, no NaN, in English and Arabic, on every trend view', () => {
  const BANNED = [/\bcompliant\b/i, /\bcertified\b/i, /real time/i, /\bfirst\b/i, /\bonly\b/i, /\bunique\b/i, /\bpredict/i, /\bprevent/i, /due to/i, /because of/i, /root cause/i,
    /siemens|desigo|sentron|vertiv|schneider|eaton|nvidia|khazna|dowfrost|coolchip|gb200|nvl72|reinhausen|\bJ2\b/i, /الوقت الحقيقي|الوقت الفعلي/, /الوحيد|فريد من نوعه/, /بسبب/, /[–—!]/, /NaN|undefined|dc\.cdu\.|\*\*/]
  for (const lang of ['en', 'ar']) {
    const { cduAt, window } = overview('demo', lang)
    popStub(window)
    for (const metric of ['app', 'fil', 'fkw', 'fill', 'dew']) for (const range of ['24', '7', '30']) {
      const html = cduAt({ dcCduMetric: metric, dcCduRange: range }), txt = cdText(html) + ' ' + pops(html).join(' ')
      for (const re of BANNED) assert.doesNotMatch(txt, re, lang + ' ' + metric + range)
    }
    if (lang === 'ar') { const html = cduAt({}); assert.match(cdText(html), /التبريد السائل/); assert.match(html, /dir="rtl"/); assert.match(html, /data-chip="cool"/) }
  }
})

test('Liquid cooling (CDU): Live mode with no plant data says Not configured, and the page is in the sub-pages', () => {
  const { cduAt, window } = overview('live')
  assert.match(cdText(cduAt({})), /Not configured/)
  assert.ok(window.EKO_LAYOUTS['dc-cdu'])
})

// the acts of the CDU page, driven on a page-state copy of the harness's E (no timers, a stub document for the drawer's inputs)
function cduDrive(mode = 'demo', lang = 'en', role) {
  const typed = {}, doc = { addEventListener() {}, querySelector: () => null, querySelectorAll: () => Object.entries(typed).map(([f, value]) => ({ dataset: { f }, value })) }
  const o = overview(mode, lang, doc)
  popStub(o.window)
  o.window.setTimeout = () => 0
  const E2 = { ...o.E, state: {}, set(p) { Object.assign(this.state, p) } }
  if (role) E2.role = () => role
  o.window.EKO = E2
  const acts = o.window.EKO_PLUGIN_ACTS
  const fire = (act, data = {}) => acts[act]({ dataset: data, closest: () => null })
  const html = () => o.window.EKO_P.WIDGETS.dcCdu(E2)
  return { ...o, E2, fire, html, typed, data: o.data }
}
const sub = html => cdText(html.match(/<div class="dcCduSub">[\s\S]*?<\/div><\/div>/)?.[0] || html)

test('Liquid cooling (CDU): Coolant tab shows the lab result against its limits, and the online reading', () => {
  const { fire, html } = cduDrive()
  fire('dcCduTab', { v: 'coolant' })
  const h = html(), t = cdText(h.match(/data-tab="coolant"[\s\S]*?<\/table>[\s\S]*?<\/p>/)[0])
  assert.match(t, /Last lab result \d+ \w+ \d{4} · Site laboratory \(assumed\) · LAB-AI-2610/)
  assert.match(t, /Glycol 26\.5 % 24 to 29 % Within/)
  assert.match(t, /pH \(IAT\) 9\.4 8 to 10\.5 Within/)
  assert.match(t, /Reserve alkalinity 6\.2 mL above 4 mL Within/)
  assert.match(t, /Copper 0\.4 ppm below 3 ppm Within/)
  assert.equal((h.match(/<tr data-k="\w+"/g) || []).length, 8)
  assert.doesNotMatch(h, /data-out="1"/)
  assert.match(cdText(h), /Next sample due \d+ \w+ \d{4} · Online now: pH 9\.1, conductivity 1,850 µS\/cm, turbidity not fitted/)
})

test('Liquid cooling (CDU): Baseline tab compares now with commissioning at the same load band', () => {
  const { fire, html } = cduFills(cduDrive())
  fire('dcCduTab', { v: 'baseline' })
  const t = cdText(html().match(/data-tab="baseline"[\s\S]*?<\/ul>|data-tab="baseline"[\s\S]*?<\/p><\/div>/)[0])
  assert.match(t, /Load band 90 to 100 % \(now 100 %\)/)
  assert.match(t, /Approach 3\.4 K 4\.0 K \+0\.6 K/)
  assert.match(t, /ΔT 10\.0 K 10\.0 K/)
  assert.match(t, /Flow 1,224 L\/min 1,224 L\/min/)
  assert.match(t, /Pump speed for this flow 68 % 70 % \+2 %/)
  assert.match(t, /Fill events a week 1 3/)
  assert.match(t, /Hydrostatic 9 bar for 60 min: pass · flush: pass · failure mode tests: 4 of 4 pass/)
})

test('Liquid cooling (CDU): Maintenance tab has run hours, the changeover, filter and service dates and the log, newest first', () => {
  const { fire, html } = cduDrive()
  fire('dcCduTab', { v: 'maint' })
  const h = html(), t = cdText(h.match(/data-tab="maint"[\s\S]*$/)[0])
  assert.match(t, /CDU-AI-01 pump A 6,240 h Running/); assert.match(t, /CDU-AI-02 pump B 395 h Stopped/)
  assert.match(t, /Last pump changeover .*, 13 days ago, weekly/)
  assert.match(t, /Filter last cleaned .*; loading 47 %/); assert.match(t, /Next service \d+ \w+ \d{4}/)
  const log = [...h.match(/<ul class="dcCduLog">[\s\S]*?<\/ul>/)[0].matchAll(/<li>[\s\S]*?<\/li>/g)].map(m => cdText(m[0]))
  assert.equal(log.length, 5)
  assert.match(log[0], /Top up 4 L Shift technician · WO-AI-0412/); assert.match(log[2], /Pump changeover/); assert.match(log[4], /Filter cleaned Mechanical contractor · WO-AI-0233/)
  assert.match(h, /<button type="button" class="btnG btnSm" disabled title="[^"]*">Open in CAFM<\/button>/)
})

test('Liquid cooling (CDU): the alarm rules card lists the 26 rules in two groups and replaces the alarms panel', () => {
  const { fire, html } = cduDrive()
  assert.match(html(), /class="btnG btnSm dcCduRulesB" data-act="dcCduOv" data-v="rules">Alarm rules \(26\)</)
  fire('dcCduOv', { v: 'rules' })
  const h = html()
  assert.doesNotMatch(h, /dcCard dcCduD"/)
  assert.equal((h.match(/<tr data-r="A\d\d"/g) || []).length, 26)
  const cdu = h.match(/data-by="cdu"/g).length, eko = h.match(/data-by="eko"/g).length
  assert.equal(cdu + eko, 26); assert.ok(cdu > 8 && eko > 8)
  const t = cdText(h.match(/<div class="alcard dcCard dcCduOv" data-ov="rules">[\s\S]*?<\/div><\/div>$|<div class="alcard dcCard dcCduOv" data-ov="rules">[\s\S]*?<\/aside>/)[0])
  assert.match(t, /Leak detector Critical · immediate · Default from: OCP Deschutes; vendor Critical/)
  assert.match(t, /TCS supply more than 2 K above setpoint · after 2 min/)
  assert.match(t, /Facility valve at 95 % or more for 10 min · after 10 min/)
  assert.match(t, /Fill events above baseline · immediate/)
  fire('dcCduOv', { v: '' })
  assert.match(html(), /dcCard dcCduD"/)
})

test('Liquid cooling (CDU): acknowledging takes two presses, records who and when in EKO, and nothing else changes', () => {
  const { fire, html, E2, data } = cduFills(cduDrive()), before = JSON.stringify(data.alarms)
  assert.match(html(), /data-act="dcCduAck" data-id="A19" aria-pressed="false">Acknowledge in EKO</)
  fire('dcCduAck', { id: 'A19' })
  let h = html()
  assert.match(h, /role="alert"><b>Acknowledge "Fill events above baseline" in EKO\? Nothing is sent to the CDU or the BMS\.<\/b>/)
  assert.doesNotMatch(h, /data-k="noted"/)
  fire('dcCduDisarm'); assert.doesNotMatch(html(), /role="alert"><b>Acknowledge/)
  fire('dcCduAck', { id: 'A19' }); fire('dcCduAck', { id: 'A19' })
  h = html()
  assert.match(cdText(h.match(/<p class="dcCduNoted" data-k="noted">[\s\S]*?<\/p>/)[0]), /Acknowledged in EKO by .+ \(.+\) at \d\d:\d\d\. Nothing is sent to the CDU or the BMS\./)
  assert.match(cdText(h), /EKO rule: the source has no acknowledgement/)
  assert.equal(E2.state.dcCduArm, null)
  assert.equal(JSON.stringify(data.alarms), before)   // the site's alarms are untouched
})

test('Liquid cooling (CDU): a drawer checks its fields, adds a record, and an out of limit lab result raises its rule', () => {
  const { fire, html, typed, E2 } = cduDrive()
  fire('dcCduTab', { v: 'coolant' }); fire('dcCduOv', { v: 'dr:lab' })
  let h = html()
  assert.match(h, /role="dialog" aria-label="Add lab result"/); assert.equal((h.match(/<input type="text"/g) || []).length, 11)
  assert.match(h, /<input type="text" inputmode="numeric" data-f="date" value="\d{4}-\d\d-\d\d" dir="ltr">/)
  fire('dcCduSave', { v: 'lab' })
  h = html(); assert.match(h, /role="alert">Check the marked fields/); assert.match(h, /data-bad="1"/)
  Object.assign(typed, { lab: 'Site laboratory', ref: 'LAB-AI-2700', glycolPct: '26', ph: '7.2', reserveMl: '6', cuPpm: '0.5', fePpm: '0.5', hardPpm: '10', clPpm: '4', so4Ppm: '6' })
  fire('dcCduSave', { v: 'lab' })
  assert.equal(E2.state.dcCduOv, null); assert.equal(E2.state.dcCduRecs.lab.length, 1)
  h = html()
  assert.match(cdText(h.match(/data-tab="coolant"[\s\S]*?<\/table>/)[0]), /LAB-AI-2700[\s\S]*pH \(IAT\) 7\.2 8 to 10\.5 Outside/)
  assert.match(h, /data-r|data-al="A23" data-p="medium"/); assert.match(cdText(h), /Lab result outside in use limits/)
  assert.equal(cduChips(h).loop.st, 'alarm'); assert.match(cduChips(h).loop.text, /Lab result outside limits/)
})

test('Liquid cooling (CDU): the log and baseline drawers add records; an unsaved drawer asks before it closes; others cannot add', () => {
  const { fire, html, typed, E2 } = cduDrive()
  fire('dcCduTab', { v: 'maint' }); fire('dcCduOv', { v: 'dr:log' })
  Object.assign(typed, { item: 'Strainer check', wo: 'WO-AI-0500', l: '' })
  fire('dcCduSave', { v: 'log' })
  assert.match(cdText(html().match(/<ul class="dcCduLog">[\s\S]*?<\/ul>/)[0]), /^\d+ \w+ \d\d:\d\d Strainer check [^·]+ \(.+\) · WO-AI-0500 Top up/ ? /./ : /Strainer check/)
  assert.equal(E2.state.dcCduRecs.log.length, 1)
  for (const k of Object.keys(typed)) delete typed[k]
  fire('dcCduTab', { v: 'baseline' }); fire('dcCduOv', { v: 'dr:base' })
  Object.assign(typed, { lo: '90', approachK: '3.5', dtK: '10', flowLpm: '1224', speedPct: '68', dpBar: '1.2' })
  fire('dcCduSave', { v: 'base' })
  assert.match(cdText(html().match(/<ul class="dcCduLog">[\s\S]*?<\/ul>/)[0]), /Load band 90 to 100 % \(now 100 %\)/)
  fire('dcCduOv', { v: 'dr:lab' })
  assert.match(html(), /data-act="dcCduCancel">Cancel</)
  fire('dcCduCancel'); assert.equal(E2.state.dcCduOv, null)
  const t = cduDrive('demo', 'en', 'technician')
  t.fire('dcCduTab', { v: 'coolant' })
  assert.match(t.html(), /<button type="button" class="btnG btnSm" disabled title="Engineers add records">Add lab result<\/button>/)
})

test('Liquid cooling (CDU): no banned wording, no maker names, no NaN on the tabs and cards, in English and Arabic', () => {
  const BANNED = [/\bcompliant\b/i, /\bcertified\b/i, /real time/i, /\bfirst\b/i, /\bonly\b/i, /\bunique\b/i, /\bpredict/i, /\bprevent/i, /due to/i, /because of/i, /root cause/i,
    /siemens|desigo|sentron|vertiv|schneider|eaton|nvidia|khazna|dowfrost|coolchip|gb200|nvl72|reinhausen|\bJ2\b/i, /الوقت الحقيقي|الوقت الفعلي/, /الوحيد|فريد من نوعه/, /بسبب/, /[–—!]/, /NaN|undefined|dc\.cdu\.|\*\*|\{\w+\}/]
  for (const lang of ['en', 'ar']) {
    const d = cduDrive('demo', lang)
    for (const [tab, ov] of [['trends', null], ['coolant', null], ['baseline', null], ['maint', null], ['coolant', 'dr:lab'], ['baseline', 'dr:base'], ['maint', 'dr:log'], ['trends', 'rules']]) {
      d.fire('dcCduTab', { v: tab }); d.fire('dcCduOv', { v: ov || '' })
      const h = d.html(), txt = cdText(h) + ' ' + pops(h).join(' ')
      for (const re of BANNED) assert.doesNotMatch(txt, re, lang + ' ' + tab + ' ' + ov)
    }
    d.fire('dcCduOv', { v: '' }); d.fire('dcCduAck', { id: 'A19' })
    for (const re of BANNED) assert.doesNotMatch(cdText(d.html()), re, lang + ' armed')
    if (lang === 'ar') assert.match(cdText(d.html()), /قواعد الإنذار/)
  }
})

const card = html => cdText((html.match(/<div class="alcard dcCard dcCduPart"[\s\S]*?<\/aside>/) || [''])[0])
const diag = { closest: sel => (sel === '.dcCduCv' ? {} : null) }

test('Liquid cooling (CDU): every part of the loop view is a button; pressing one opens its card and lights its links', () => {
  const { html, E2, window } = cduDrive(), act = (v, inDrawing) => window.EKO_PLUGIN_ACTS.dcCduSel({ dataset: { v }, closest: inDrawing ? diag.closest : () => null })
  const h0 = html()
  assert.equal((h0.match(/<button type="button" class="dcCduBox[^"]*" data-box=/g) || []).length, 13)
  assert.doesNotMatch(h0, /dcCduDim|dcCduPart/)
  act('CDU-AI-01', true)
  let h = html()
  assert.equal(E2.state.dcCduSel, 'CDU-AI-01')
  assert.match(h, /data-box="CDU-AI-01" data-act="dcCduSel" data-v="CDU-AI-01" aria-pressed="true"/)
  const dimmed = [...h.matchAll(/class="dcCduBox[^"]*dcCduDim[^"]*" data-box="([^"]+)"/g)].map(m => m[1])
  assert.ok(!dimmed.includes('CDU-AI-01') && !dimmed.includes('FWL-AI') && !dimmed.includes('MAN-AI-01'))
  assert.ok(dimmed.includes('DRY-AI') && dimmed.includes('CDU-AI-02') && dimmed.includes('RK-AI-03'), dimmed.join())
  assert.equal((h.match(/<g class="dcCduPipe[^"]*dcCduDim"/g) || []).length > 20, true)
  const t = card(h)
  assert.match(t, /^CDU-AI-01 Duty ×/)
  assert.match(t, /Heat exchanger Plate Pumps running 1 \/ 2 Pump speed 70 % Valve 48 % Filter ΔP 0\.12 bar Leak none Reservoir level 82 % Ready Yes/)
  assert.match(t, /Secondary supply \/ return 42\.0 °C \/ 52\.0 °C Differential pressure setpoint 1\.2 bar Flow 1,224 L\/min Heat to liquid 816 kW/)
  assert.match(t, /Depends on FWL-AI Feeds MAN-AI-01 \(Standby\)|Depends on FWL-AI Feeds MAN-AI-01/)
  assert.match(t, /Assumed: Coolant distribution unit, duty/)
  assert.doesNotMatch(h, /class="alcard dcCard dcCduD"/)
  act('CDU-AI-01', true); assert.equal(E2.state.dcCduSel, null); assert.match(html(), /class="alcard dcCard dcCduD"/)
})

test('Liquid cooling (CDU): the cards of the standby CDU, a rack, the dry coolers, facility water and the manifold, and the links between them', () => {
  const { html, window, E2 } = cduDrive(), act = v => window.EKO_PLUGIN_ACTS.dcCduSel({ dataset: { v }, closest: () => null })
  act('CDU-AI-02'); let t = card(html())
  assert.match(t, /^CDU-AI-02 Standby/); assert.match(t, /Pumps running 0 \/ 2 Pump speed 0 % Valve 0 % Filter ΔP 0\.10 bar Leak none Reservoir level 81 % Ready Yes/)
  assert.doesNotMatch(t, /Secondary supply/)
  act('RK-AI-05'); t = card(html())
  assert.match(t, /^RK-AI-05 .*IT load 120 kW Heat to liquid 102 kW Flow 153 L\/min Supply \/ return 42\.0 °C \/ 52\.0 °C/)
  assert.match(t, /Depends on MAN-AI-01 Feeds Nothing in this illustration/)
  act('DRY-AI'); t = card(html())
  assert.match(t, /^Dry coolers DRY-AI × Units DRY-AI-01, DRY-AI-02, DRY-AI-03, DRY-AI-04 Fans 26 kW Adiabatic assist Off Water this hour WM-AI-01: 0 L\/h/)
  assert.match(t, /Depends on Nothing in this illustration Feeds FWL-AI/)
  act('FWL-AI'); t = card(html())
  assert.match(t, /^Facility water FWL-AI × Supply \/ return 38\.0 °C \/ 48\.0 °C Class W40, supply limit 40 °C Depends on DRY-AI Feeds CDU-AI-01 CDU-AI-02/)
  act('MAN-AI-01'); t = card(html())
  assert.match(t, /^Row manifold MAN-AI-01 × Total flow 1,224 L\/min Supply \/ return 42\.0 °C \/ 52\.0 °C Sensed per rack Flow, supply and return, 8 racks/)
  assert.match(t, /Depends on CDU-AI-01 CDU-AI-02 Feeds RK-AI-01 to RK-AI-08 \(8 racks\)/)
  assert.match(html(), /data-act="dcCduSel" data-v="CDU-AI-02">CDU-AI-02<\/button>/)
  // opening the rules card lets the part go, and pressing a part closes the rules card
  window.EKO_PLUGIN_ACTS.dcCduOv({ dataset: { v: 'rules' } }); assert.equal(E2.state.dcCduSel, null)
  act('RK-AI-01'); assert.equal(E2.state.dcCduOv, null); assert.match(card(html()), /^RK-AI-01/)
  act(''); assert.equal(E2.state.dcCduSel, null)
  act('NOT-A-PART'); assert.doesNotMatch(html(), /dcCduPart/)
})

test('Liquid cooling (CDU): the part cards have no banned wording or maker names, in English and Arabic', () => {
  const BANNED = [/\bfirst\b/i, /\bonly\b/i, /\bunique\b/i, /\bpredict/i, /siemens|desigo|vertiv|schneider|nvidia|khazna|dowfrost|coolchip|gb200|nvl72|reinhausen|\bJ2\b/i, /الوحيد|فريد من نوعه/, /[–—!]/, /NaN|undefined|dc\.cdu\.|\{\w+\}/]
  for (const lang of ['en', 'ar']) {
    const d = cduDrive('demo', lang)
    for (const id of ['DRY-AI', 'FWL-AI', 'CDU-AI-01', 'CDU-AI-02', 'MAN-AI-01', 'RK-AI-01', 'RK-AI-08']) {
      d.window.EKO_PLUGIN_ACTS.dcCduSel({ dataset: { v: id }, closest: () => null })
      const h = d.html(), txt = card(h) + ' ' + pops(h).join(' ')
      assert.ok(card(h).length > 40, id)
      for (const re of BANNED) assert.doesNotMatch(txt, re, lang + ' ' + id)
    }
    if (lang === 'ar') assert.match(card(d.html()), /يعتمد على/)
  }
})

const inv = html => cdText((html.match(/<div class="alcard dcCard dcCduOv dcCduInv"[\s\S]*?<\/aside>/) || [''])[0])
const lkc = html => cdText((html.match(/<div class="alcard dcCard dcCduLkCard"[\s\S]*?<\/aside>/) || [''])[0])

test('Liquid cooling (CDU): an alarm row opens its investigation, with what EKO reads, where, what to check and what the operator does', () => {
  const { fire, html, E2 } = cduFills(cduDrive())
  assert.match(html(), /<button type="button" class="dcCduAt dcCduAtB" data-act="dcCduOv" data-v="inv:A19" aria-label="Fill events above baseline: Open the investigation for A19"/)
  fire('dcCduOv', { v: 'inv:A19' })
  let h = html(), t = inv(h)
  assert.doesNotMatch(h, /class="alcard dcCard dcCduD"/)
  assert.match(t, /^‹ Back to Liquid cooling Investigation ×/)
  assert.match(t, /Fill events above baseline/)
  assert.match(t, /What EKO reads Fill pump starts: 3 in 7 days; the rule raises above 2 times the commissioning rate of 1 a week\./)
  assert.match(t, /Where .*make-up tank and fill pump/)
  assert.match(t, /What to check Look for coolant on the floor[\s\S]*Compare the tank level fall \(2\.5 % in 7 days\)[\s\S]*Check the quick disconnects/)
  assert.equal((h.match(/<ul class="dcCduCk">[\s\S]*?<\/ul>/)[0].match(/<li>/g) || []).length, 3)
  assert.match(t, /What the operator does Acknowledge in EKO Raise request \(simulated\)/)
  assert.match(t, /The alarm clears when its condition ends; EKO cannot clear it\./)
  // acknowledge: two presses, the same record as on the alarms panel
  fire('dcCduAck', { id: 'A19' }); assert.match(inv(html()), /Acknowledge "Fill events above baseline" in EKO\?/)
  fire('dcCduAck', { id: 'A19' }); assert.match(inv(html()), /Acknowledged in EKO by .+ at \d\d:\d\d/)
  // the request is simulated and says so
  assert.doesNotMatch(inv(html()), /Request drafted/)
  fire('dcCduWo', { id: 'A19' }); assert.match(inv(html()), /Request drafted at \d\d:\d\d, simulated: not sent to CAFM/)
  fire('dcCduOv', { v: '' }); h = html()
  assert.match(h, /class="alcard dcCard dcCduD"/); assert.match(cdText(h), /Acknowledged in EKO by/)
  // an alarm that is not active, or a made up id, falls back to the alarms panel
  fire('dcCduOv', { v: 'inv:A01' }); assert.match(html(), /class="alcard dcCard dcCduD"/); assert.doesNotMatch(html(), /dcCduInv/)
  E2.state.dcCduOv = 'inv:nonsense'; assert.match(html(), /class="alcard dcCard dcCduD"/)
})

test('Liquid cooling (CDU): the Walkthroughs menu lists five, offers the CDU fault and the leak, and states why the 3D ones are not offered', () => {
  const { fire, html, E2 } = cduDrive()
  assert.match(html(), /class="btnG btnSm dcCduWkB" data-act="dcCduMenu" aria-expanded="false"/); assert.doesNotMatch(html(), /dcCduWkm/)
  fire('dcCduMenu'); const h = html(), items = [...h.matchAll(/<button type="button" class="dcCduWki"[\s\S]*?<\/button>/g)].map(m => m[0])
  assert.match(h, /aria-expanded="true" aria-controls="dcCduWkm"/); assert.equal(items.length, 5)
  assert.deepEqual(items.map(i => /data-v="(\w+)"/.exec(i)[1]), ['heat', 'pow', 'fault', 'leak', 'irk'])
  assert.deepEqual(items.map(i => / disabled/.test(i)), [true, true, false, false, true])
  assert.match(cdText(items[0]), /^Heat path · 3D view Needs the 3D view, which is not on screen here$/)
  assert.match(cdText(items[2]), /^CDU fault playback · this view$/); assert.match(cdText(items[3]), /^Leak scenario · diagram$/)
  assert.match(cdText(items[4]), /^Alternative design: in-rack CDUs \(illustrative\) · 3D view/)
  fire('dcCduWalk', { v: 'heat' }); assert.equal(E2.state.dcCduWk, undefined)   // a 3D walkthrough cannot be started
  fire('dcCduMenu'); assert.doesNotMatch(html(), /dcCduWkm/)
})

test('Liquid cooling (CDU): the CDU fault playback stops the duty CDU, lights the path, and changes nothing on the site', () => {
  const { fire, html, E2, data } = cduDrive(), before = JSON.stringify(data)
  fire('dcCduWalk', { v: 'fault' })
  let h = html()
  assert.equal(E2.state.dcCduWk, 'fault')
  assert.match(cdText(h.match(/<div class="dcCduWk"[\s\S]*?<\/div>/)[0]), /^Walkthrough: CDU fault playback · showing the diagram .*Exit walkthrough$/)
  const box = id => cdText(h.match(new RegExp('<button type="button" class="dcCduBox[^"]*" data-box="' + id + '"[\\s\\S]*?</button>'))[0])
  assert.match(box('CDU-AI-01'), /Pumps 0 of 2 · 0 % .*Stopped/); assert.match(box('CDU-AI-02'), /Pumps 1 of 2 · 70 % .*Took over/)
  assert.match(h, /class="dcCduBox dcCduCdu dcCduPathB[^"]*" data-box="CDU-AI-02"|class="dcCduBox dcCduCdu[^"]*dcCduPathB[^"]*" data-box="CDU-AI-02"/)
  const dimmed = [...h.matchAll(/class="dcCduBox[^"]*dcCduDim[^"]*" data-box="([^"]+)"/g)].map(m => m[1]); assert.deepEqual(dimmed.sort(), ['DRY-AI', 'FWL-AI'])
  const t = cdText(h.match(/<div class="alcard dcCard dcCduWi"[\s\S]*?<\/aside>/)[0])
  assert.match(t, /^What if CDU-AI-01 trips CDU-AI-01 served RK-AI-01 to RK-AI-08 \(8 racks\) through MAN-AI-01\./)
  assert.match(t, /CDU-AI-02 takes over the 816 kW to liquid; the secondary supply holds 42 °C \(modelled\)\./)
  assert.match(t, /No alarm record is created and no site count changes\. Clear$/)
  assert.doesNotMatch(h, /class="alcard dcCard dcCduD"/)
  assert.equal(JSON.stringify(data), before)
  fire('dcCduWkX'); h = html()
  assert.equal(E2.state.dcCduWk, null); assert.doesNotMatch(h, /dcCduWi|class="dcCduWk"|dcCduPathB/); assert.match(box('CDU-AI-01'), /Pumps 1 of 2 · 70 %.*Duty, running/)
  assert.match(h, /class="alcard dcCard dcCduD"/)
})

test('Liquid cooling (CDU): the leak scenario goes through four steps, shows the leak on the drawing and the dip in the tile, and ends clean', () => {
  const { fire, html, E2, data } = cduFills(cduDrive()), before = JSON.stringify(data)
  fire('dcCduWalk', { v: 'leak' })
  let h = html(), t = lkc(h)
  assert.match(cdText(h.match(/<div class="dcCduWk"[\s\S]*?<\/div>/)[0]), /^Walkthrough: Leak scenario · showing the diagram/)
  assert.match(t, /^Leak under the row manifold at RK-AI-05 .*Step 1 of 4 Leak detected/)
  assert.match(t, /The leak rope under MAN-AI-01 at RK-AI-05 reports Critical, zone LD-AI-Z2\./)
  assert.match(t, /Read from CDU-AI-01 at \d\d:\d\d \(demo clock\)\./); assert.match(t, /A leak detector reports one of three states: OK, Warning or Critical\./)
  assert.match(t, /Back Next Reset/); assert.match(h, /data-act="dcCduLk" data-v="back" disabled/)
  // the drawing: the reader and the rack outlined, the zone's racks marked, a dashed zone, the path lit
  assert.match(cdText(h.match(/<button type="button" class="dcCduBox[^"]*" data-box="CDU-AI-01"[\s\S]*?<\/button>/)[0]), /Leak Critical/)
  assert.match(h, /class="dcCduBox dcCduRk dcCduLkr[^"]*" data-box="RK-AI-05"/); assert.match(h, /class="dcCduBox dcCduRk dcCduLkz[^"]*" data-box="RK-AI-04"/); assert.match(h, /class="dcCduBox dcCduRk dcCduLkz[^"]*" data-box="RK-AI-06"/)
  assert.equal((h.match(/class="dcCduZone" data-zone="LD-AI-Z2"/g) || []).length, 1)
  assert.match(h, /class="dcCduBox dcCduRk[^"]*dcCduDim[^"]*" data-box="RK-AI-01"/); assert.doesNotMatch(h, /class="dcCduBox dcCduRk[^"]*dcCduDim[^"]*" data-box="RK-AI-05"/)
  assert.match(cdText(h.match(/<span class="alcardt">Loop view[\s\S]*?<\/div>/i) ? h.match(/<span class="alcardt">Loop view[\s\S]*?<\/div>/i)[0] : h), /Rope zone LD-AI-Z2 \(assumed\)/)
  assert.equal(cduChips(h).leak.st, 'alarm'); assert.match(cduChips(h).leak.text, /Leak LD-AI-Z2 Critical/)
  assert.doesNotMatch(cduTiles(h).dp, /From 1\.2 bar/)
  fire('dcCduLk', { v: 'next' }); h = html(); t = lkc(h)
  assert.match(t, /Step 2 of 4 What it affects/); assert.match(t, /RK-AI-05, and the racks beside it: .*zone LD-AI-Z2 covers RK-AI-04, RK-AI-05, RK-AI-06 \(zone layout assumed\)\./)
  assert.match(t, /Secondary differential pressure 1\.20 to 1\.15 bar over the last minutes \(assumed\)/); assert.match(t, /Reservoir level 82 to 80 % \(assumed\)/)
  assert.match(t, /Last 15 min \(assumed\) ΔP 1\.15 bar Level 80\.0 % /); assert.equal((h.match(/class="dcCduLkSp /g) || []).length, 2)
  assert.match(cduTiles(h).dp, /^Differential pressure 1\.15 bar/); assert.match(cduTiles(h).dp, /From 1\.2 bar \(assumed\)/)
  assert.match(cdText(h.match(/<button type="button" class="dcCduBox[^"]*" data-box="CDU-AI-01"[\s\S]*?<\/button>/)[0]), /Level 80\.0 % Leak Critical/)
  fire('dcCduLk', { v: 'next' }); t = lkc(html())
  assert.match(t, /Step 3 of 4 What to check/); assert.match(t, /Isolation valves for RK-AI-05 Not in the data No valve point for this rack in the demo data/)
  assert.match(t, /Drip tray under RK-AI-05 Check on site No drip tray sensor in the demo data\./); assert.match(t, /Standby CDU-AI-02 Standby, ready Ready to take the loop; level 81 %, from the CDU controller\./)
  fire('dcCduLk', { v: 'next' }); h = html(); t = lkc(h)
  assert.match(t, /Step 4 of 4 What the operator does/); assert.match(t, /Acknowledge in EKO .*Raise a work order request for RK-AI-05\. Raise request \(simulated\)/)
  assert.match(t, /The source system clears the alarm when the leak is dry/); assert.match(t, /Back Finish Reset/); assert.doesNotMatch(h, /disabled/)
  fire('dcCduAck', { id: 'leak' }); assert.match(lkc(html()), /Note the leak in EKO\? Nothing is sent to the CDU or the BMS\./)
  fire('dcCduAck', { id: 'leak' }); assert.match(lkc(html()), /Acknowledged in EKO by .+ \(.+\) at \d\d:\d\d/)
  fire('dcCduWo', { id: 'leak' }); assert.match(lkc(html()), /Request drafted at \d\d:\d\d, simulated: not sent to CAFM/)
  fire('dcCduLk', { v: 'back' }); assert.equal(E2.state.dcCduLk, 3); fire('dcCduLk', { v: 'next' })
  assert.equal(JSON.stringify(data), before)   // no alarm record, nothing written
  fire('dcCduLk', { v: 'reset' }); h = html()
  assert.equal(E2.state.dcCduWk, null); assert.equal(E2.state.dcCduNoted.leak, undefined); assert.equal(E2.state.dcCduWo.leak, undefined)
  assert.doesNotMatch(h, /dcCduLkCard|dcCduZone|dcCduLkr|class="dcCduWk"/); assert.doesNotMatch(cduChips(h).leak.text, /Critical/); assert.match(cduChips(h).leak.text, /fill starts/); assert.match(cduTiles(h).dp, /^Differential pressure 1\.2 bar/)
  assert.match(cdText(h), /Acknowledge in EKO/)
})

test('Liquid cooling (CDU): pressing a part or opening a card ends a walkthrough; starting another replaces it', () => {
  const { fire, html, E2, window } = cduDrive()
  fire('dcCduWalk', { v: 'leak' }); fire('dcCduLk', { v: 'next' }); fire('dcCduWalk', { v: 'fault' })
  assert.equal(E2.state.dcCduWk, 'fault'); assert.equal(E2.state.dcCduLk, 0); assert.doesNotMatch(html(), /dcCduLkCard|dcCduZone/)
  window.EKO_PLUGIN_ACTS.dcCduSel({ dataset: { v: 'RK-AI-02' }, closest: () => null })
  assert.equal(E2.state.dcCduWk, null); assert.match(html(), /dcCduPart/); assert.doesNotMatch(html(), /dcCduWi/)
  fire('dcCduWalk', { v: 'leak' }); assert.equal(E2.state.dcCduSel, null); assert.doesNotMatch(html(), /dcCduPart/)
  fire('dcCduOv', { v: 'rules' }); assert.equal(E2.state.dcCduWk, null); assert.match(html(), /data-ov="rules"/)
  fire('dcCduWalk', { v: 'leak' }); assert.equal(E2.state.dcCduOv, null)
  fire('dcCduMenu'); fire('dcCduMenu'); assert.equal(E2.state.dcCduMenu, false)
})

test('Liquid cooling (CDU): the investigation and walkthrough cards have no banned wording, no maker names, no raw keys, in English and Arabic', () => {
  const BANNED = [/\bfirst\b/i, /\bonly\b/i, /\bunique\b/i, /\bpredict/i, /\bprevent/i, /due to/i, /because of/i, /root cause/i, /siemens|desigo|vertiv|schneider|nvidia|khazna|dowfrost|coolchip|gb200|nvl72|reinhausen|\bJ2\b/i, /الوحيد|فريد من نوعه/, /بسبب/, /[–—!]/, /NaN|undefined|dc\.cdu\.|\{\w+\}|\*\*/]
  for (const lang of ['en', 'ar']) {
    const d = cduDrive('demo', lang)
    const seen = []
    d.fire('dcCduOv', { v: 'inv:A19' }); seen.push(d.html()); d.fire('dcCduAck', { id: 'A19' }); seen.push(d.html()); d.fire('dcCduWo', { id: 'A19' }); seen.push(d.html())
    d.fire('dcCduMenu'); seen.push(d.html())
    d.fire('dcCduWalk', { v: 'fault' }); seen.push(d.html())
    d.fire('dcCduWalk', { v: 'leak' }); for (let i = 1; i <= 4; i++) { seen.push(d.html()); d.fire('dcCduLk', { v: 'next' }) }
    d.fire('dcCduAck', { id: 'leak' }); seen.push(d.html()); d.fire('dcCduAck', { id: 'leak' }); d.fire('dcCduWo', { id: 'leak' }); seen.push(d.html())
    for (const h of seen) { const txt = cdText(h) + ' ' + pops(h).join(' '); for (const re of BANNED) assert.doesNotMatch(txt, re, lang) }
    if (lang === 'ar') { d.fire('dcCduWkX'); d.fire('dcCduWalk', { v: 'fault' }); assert.match(cdText(d.html()), /ماذا لو فُصلت/); assert.match(lkc((d.fire('dcCduWalk', { v: 'leak' }), d.html())), /الخطوة 1 من 4/) }
  }
})

function wiDrive(lang = 'en') {
  const doc = { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] }
  const o = overview('demo', lang, doc)
  popStub(o.window)
  o.window.setTimeout = () => 0
  const E2 = { ...o.E, state: {}, navName: () => 'Power chain', set(p) { Object.assign(this.state, p) } }
  o.window.EKO = E2
  const fire = (act, data = {}) => o.window.EKO_PLUGIN_ACTS[act]({ dataset: data, closest: () => null })
  const html = () => o.window.EKO_P.WIDGETS[o.window.EKO_LAYOUTS['dc-power'].widgets[0].type](E2)
  return { ...o, E2, fire, html }
}
const wiCard = h => cdText((h.match(/<aside class="dcNc alcard dcWiCard"[\s\S]*?<\/aside>/) || [''])[0])
const wiTiles = h => cdText((h.match(/<div class="dcTiles">[\s\S]*?<\/div><div class="pftabs|<div class="dcTiles">[\s\S]*?<div class="pftabs/) || [''])[0])

test('Power chain What if: every tile has a short What if link in its header that names its asset; the chiller one goes to Capacity', () => {
  const { html, fire, E2 } = wiDrive(), h = html()
  assert.equal((h.match(/class="dcTileGo dcWiGo"/g) || []).length, 4)
  assert.match(h, /data-act="dcWi" data-v="GEN-DC-GF-01" title="What if GEN-DC-GF-01 is out" aria-label="What if GEN-DC-GF-01 is out">What if</)
  assert.match(h, /data-act="dcWi" data-v="UPS-2B" title="What if UPS-2B is out"[^>]*>What if</)
  assert.match(h, /data-act="dcWi" data-v="PDU-H1E-A" title="What if PDU-H1E-A is out"[^>]*>What if</)
  assert.match(h, /data-act="dcWiCap" title="What if racks are added: Capacity"[^>]*>Capacity what if</)
  assert.match(h, /<div class="dcH"><span(?: data-dashboard-kpi-label)?>Chillers<\/span>[\s\S]*?class="dcTileGo dcWiGo"/, 'the link is in the header row')
  let to = null; E2.go = (...a) => { to = a }
  fire('dcWiCap'); assert.equal(E2.state.dcCpTab, 'wi'); assert.deepEqual(to, ['dc-capacity', 'datacentre', 'capacity'])
})

test('Power chain: a coloured tile opens its record as a whole, the planned work opens from Hall feeds, and a marker opens its own record', () => {
  const { html } = wiDrive(), h = html()
  const tiles = h.match(/<div class="dcTile"[^>]*>/g)
  assert.equal(tiles.length, 4)
  assert.match(tiles[0], /data-sev="critical" data-act="openAsset" data-asset="CH-DC-GF-03" data-tab="alarms" role="button" tabindex="0" title="Open the record of CH-DC-GF-03"/)
  assert.match(tiles[2], /data-act="openAsset" data-asset="UPS-2B"/)
  assert.match(tiles[3], /data-act="openAsset" data-asset="PDU-H1E-B"[^>]*title="Open the record of PDU-H1E-B"/, 'the planned work')
  assert.doesNotMatch(tiles[1], /data-act/, 'a tile with nothing against it is not a button')
  assert.doesNotMatch(h, /<button[^>]*class="dcTileV"/, 'the text is not a second button inside the tile')
  const mark = h.match(/<g class="dcMk" [^>]*data-asset="UPS-2B"[^>]*>/)
  assert.ok(mark && /data-act="openAsset"/.test(mark[0]) && /role="button"/.test(mark[0]), 'the alarm marker opens the record')
  const wr = h.match(/<g class="dcMk dcMkWo" [^>]*>/)
  assert.ok(wr && /data-asset="PDU-H1E-B"/.test(wr[0]) && /maintenance window WO-7299/.test(wr[0]), 'a wrench marks the planned PDU')
})

test('Power chain: the side panel of a UPS carries Open in schematic and What if it is lost; a chiller only the schematic', () => {
  const { window, E } = overview('demo', 'en', { querySelector: () => null, addEventListener() {} })
  const head = { insertAdjacentElement(where, el) { this.row = el } }
  const created = []
  const doc = { querySelector: sel => (/aphead/.test(sel) ? head : null), createElement: () => { const el = { dataset: {}, remove() {}, set innerHTML(v) { this.html = v } }; created.push(el); return el }, addEventListener() {} }
  window.document = doc
  window.EKO = { ...E, state: { assetSel: 'UPS-2B', pageId: 'dc-power' }, set() {}, go() {} }
  window.EKO_DC_UI.sidePlace(window.EKO)
  assert.match(created[0].html, /data-act="dcApSchem" data-v="UPS-2B">Open in schematic</)
  assert.match(created[0].html, /data-act="dcApWi" data-v="UPS-2B">What if UPS-2B is lost \(Power chain\)</)
  created.length = 0; head.row = null
  window.EKO.state.assetSel = 'CH-DC-GF-03'
  window.EKO_DC_UI.sidePlace(window.EKO)
  assert.match(created[0].html, /dcApSchem/); assert.doesNotMatch(created[0].html, /dcApWi/)
})

test('Power chain What if: one UPS out puts its pair on the halls alone, with the battery from the discharge table, in neutral words', () => {
  const { html, fire, E2, data } = wiDrive(), before = JSON.stringify(data)
  fire('dcWi', { v: 'UPS-2B' })
  const h = html(), t = wiCard(h)
  assert.equal(E2.state.dcWi, 'UPS-2B')
  assert.match(cdText(h.match(/<div class="dcWiBar"[\s\S]*?<\/div>/)[0]), /^What if UPS-2B is out .*Exit what if$/)
  assert.doesNotMatch(h, /class="dcBanner"/)
  assert.match(t, /^Scenario result .*UPS-2B UPS system, feed B \(assumed\)/)
  assert.match(t, /Scenario result · UPS-2B out \(assumed\), at the present loads · calculated \d\d:\d\d/)
  assert.match(t, /UPS-2A carries Data Hall 2 West and Data Hall 2 East alone: 1,344 of 2,200 kW \(61%\), battery est. 20 min \(calculated from the maker's discharge table\)/)
  assert.match(t, /Loses redundancy, one feed left: Data Hall 2 West \(A\), Data Hall 2 East \(A\)/)
  assert.match(t, /Already on one feed now \(maintenance window\): Data Hall 1 East \(A\)/)
  assert.match(t, /Hall Feeds Power headroom Data Hall 1 West A and B feeds 485 kW Data Hall 1 East On feed A 464 kW Data Hall 2 West On feed A 424 kW Data Hall 2 East On feed A 252 kW/)
  assert.match(t, /Advisory: the engine's view of the present load\. Nothing is written to the plant\./)
  assert.match(h, /<g class="dcNode"[^>]*data-wi="out"[^>]*>(?:(?!<\/g>)[\s\S])*UPS-2B/)
  assert.doesNotMatch(wiCard(h), /dcNodeMark|data-sev/); assert.doesNotMatch((h.match(/<aside class="dcNc alcard dcWiCard"[\s\S]*?<\/aside>/) || [''])[0], /data-sev/)
  assert.equal(JSON.stringify(data), before)
  // the tiles say the state after the loss, with a neutral mark and no what if links
  const tiles = h.match(/<div class="dcTiles">[\s\S]*?<\/div><\/div>/)[0]
  assert.doesNotMatch(tiles, /data-sev|dcWiGo/); assert.equal((tiles.match(/in what if/g) || []).length, 4)
  assert.match(cdText(tiles), /UPS feeds UPS-2B out; UPS-2A carries its halls alone/)
  fire('dcWiX'); const h2 = html(); assert.equal(E2.state.dcWi, null)
  assert.doesNotMatch(h2, /dcWiBar|dcWiCard|data-wi=/); assert.match(h2, /class="dcBanner"/); assert.equal((h2.match(/dcWiGo/g) || []).length, 4)
})

test('Power chain What if: a PDU out takes a hall of one feed to no supply, and the tile reads it in words', () => {
  const { html, fire } = wiDrive()
  fire('dcWi', { v: 'PDU-H1E-A' })
  const h = html(), t = wiCard(h)
  assert.match(t, /Loses its supply: Data Hall 1 East/); assert.doesNotMatch(t, /Already on one feed/)
  assert.match(t, /Data Hall 1 East No feed No feed/)
  assert.match(cdText(h.match(/<div class="dcTiles">[\s\S]*?<\/div><\/div>/)[0]), /Hall feeds Data Hall 1 East: no supply in what if/)
  assert.match(h, /data-wi="lost"/); assert.match(h, /data-wi="dead"/)
  assert.match(cdText(h.match(/<g class="dcNode"[^>]*data-v="H1E"[\s\S]*?<\/g>/)[0]), /Data Hall 1 East no supply/)
})

test('Power chain What if: generators, transfer switches, the utility and the mechanical board each say what follows', () => {
  const { html, fire } = wiDrive()
  fire('dcWi', { v: 'GEN-DC-GF-01' }); let t = wiCard(html())
  assert.match(t, /Generators: N\+1, 3,706 kW above the present facility load/); assert.match(t, /Every hall keeps A and B|No hall loses a feed it has now/)
  assert.match(cdText(html().match(/<div class="dcTiles">[\s\S]*?<\/div><\/div>/)[0]), /Generators N\+1 with 11 of 12 sets ready/)
  fire('dcWi', { v: 'ATS-A' }); t = wiCard(html())
  assert.match(t, /UPS-1A and UPS-2A ride through on battery, then lose feed A; the 12 sets cannot reach them through this switch/)
  assert.match(t, /Loses its supply: Data Hall 1 East/); assert.match(t, /Loses redundancy, one feed left: Data Hall 1 West \(B\), Data Hall 2 West \(B\), Data Hall 2 East \(B\)/)
  assert.match(cdText(html().match(/<div class="dcTiles">[\s\S]*?<\/div><\/div>/)[0]), /Feed A lost: UPS-1A, UPS-2A/)
  fire('dcWi', { v: 'UTIL-01' }); t = wiCard(html())
  assert.match(t, /Utility lost: 12 sets start and pick up in about 10 s; UPS ride through on battery, shortest UPS-2B at 25 min; the mechanical board \(906 kW\) waits for the generators/)
  assert.match(t, /No hall loses a feed it has now/)
  fire('dcWi', { v: 'ATS-M' }); t = wiCard(html())
  assert.match(t, /The mechanical board loses its supply: 906 kW of chillers, pumps and fans; the halls keep their feeds, the cooling stops \(assumed\)/)
  fire('dcWi', { v: 'UPS-1A' }); t = wiCard(html())
  assert.match(t, /UPS-1B carries Data Hall 1 West alone \(Data Hall 1 East has no feed\): 524 of 2,200 kW \(24%\), battery est. 5\d min/)
})

test('Power chain What if: a node press gives the card back, an unknown id does nothing, the events tab gives way to the chain', () => {
  const { html, fire, E2 } = wiDrive()
  fire('dcWi', { v: 'nonsense' }); assert.equal(E2.state.dcWi, undefined)
  fire('dcWi', { v: 'hall:H1W' }); assert.equal(E2.state.dcWi, undefined)
  E2.state.dcPcTab = 'events'; fire('dcWi', { v: 'UPS-1B' }); assert.equal(E2.state.dcPcTab, 'chain')
  E2.state.dcNd = 'ATS-A'; fire('dcWi', { v: 'UPS-1B' }); assert.equal(E2.state.dcNd, null)
  fire('dcWiX'); E2.state.dcNd = 'UPS-1B'
  assert.match(html(), /data-act="dcWi" data-v="UPS-1B">What if this node is out</)
  const w2 = wiDrive(); w2.fire('dcWi', { v: 'UPS-1B' }); w2.window.EKO_PLUGIN_ACTS.dcNode({ dataset: { v: 'ATS-B' } })
  assert.equal(w2.E2.state.dcWi, null); assert.doesNotMatch(w2.html(), /dcWiCard/); assert.match(w2.html(), /data-card="nd"/)
})

test('Power chain What if: no banned wording, no raw keys, no alarm colour, in English and Arabic', () => {
  const BANNED = [/\bfirst\b/i, /\bonly\b/i, /\bunique\b/i, /\bpredict/i, /\bprevent/i, /due to/i, /because of/i, /root cause/i, /[–—!]/, /الوحيد|بسبب/, /NaN|undefined|dc\.wi\.|\{\w+\}|\*\*/]
  for (const lang of ['en', 'ar']) {
    const d = wiDrive(lang)
    for (const id of ['UPS-2B', 'UPS-1A', 'PDU-H1E-A', 'PDU-H2W-B', 'ATS-A', 'ATS-B', 'ATS-M', 'UTIL-01', 'GEN-DC-GF-01']) {
      d.fire('dcWi', { v: id })
      const h = d.html(), txt = (cdText(h) + ' ' + pops(h).join(' ')).replace(/feed only/g, 'feed').replace(/ ! /g, ' ') // the drawing's own wording and alarm mark, not the what-if's
      for (const re of BANNED) assert.doesNotMatch(txt, re, lang + ' ' + id + ' ' + re)
      assert.doesNotMatch((h.match(/<aside class="dcNc alcard dcWiCard"[\s\S]*?<\/aside>/) || [''])[0], /data-sev/, id)
    }
    if (lang === 'ar') { assert.match(wiCard(d.html()), /نتيجة السيناريو/); assert.match(cdText(d.html()), /ماذا لو خرجت ⁦?GEN-DC-GF-01⁩? من الخدمة/) }
  }
})

test('Liquid cooling (CDU): the outdoor air shows in the loop view header and on the dry-cooler card, in English and Arabic', () => {
  const en = cduDrive(), h = en.html()
  const line = h.match(/<span class="dcCduOut" title="([^"]+)">([^<]+)<\/span>/)
  assert.ok(line, 'header line')
  assert.match(line[2], /^Outdoor \d+\.\d\s°C: fans alone hold 38\s°C, no water$/)
  assert.match(line[1], /^Outdoor \d+\.\d\s°C: the fans alone hold 38\s°C, the assist is off, no water this hour$/)
  en.fire('dcCduSel', { v: 'DRY-AI' })
  const t = cdText(en.html())
  assert.match(t, /Water this hour WM-AI-01: 0 L\/h Outdoor air, this hour \d+\.\d\s°C Summer design point About 1,700 L\/h \(calculated\)/)
  assert.match(t, /design water 1,700 L\/h: calculated for 816 kW at the summer design point with the assist on/)
  const ar = cduDrive('demo', 'ar'), a = ar.html()
  assert.match(a, /<span class="dcCduOut" title="[^"]*الهواء الخارجي[^"]*المراوح وحدها تحافظ على[^"]*">الخارج [^<]*°م/)
  ar.fire('dcCduSel', { v: 'DRY-AI' })
  const ta = cdText(ar.html())
  assert.match(ta, /الهواء الخارجي، هذه الساعة/); assert.match(ta, /نحو [\d,٬،.]+ ل\/س \(محسوب\)/)
  for (const s of [t, ta, line[1]]) assert.doesNotMatch(s, /NaN|undefined|dc\.cdu\.|\{\w+\}/)
})

/* ---- Add a data hall ---- */
function ahDrive(lang = 'en') {
  const typed = {}, doc = { addEventListener() {}, querySelector: () => null, querySelectorAll: () => Object.entries(typed).map(([f, value]) => ({ dataset: { f }, value })) }
  const o = overview('demo', lang, doc)
  popStub(o.window)
  o.window.setTimeout = () => 0
  const E2 = { ...o.E, state: {}, navName: () => 'Power chain', set(p) { Object.assign(this.state, p) } }
  o.window.EKO = E2
  const fire = (act, data = {}) => o.window.EKO_PLUGIN_ACTS[act]({ dataset: data, closest: () => null })
  const W = id => o.window.EKO_P.WIDGETS[o.window.EKO_LAYOUTS[id].widgets[0].type](E2)
  const ov = () => o.window.EKO_P.WIDGETS[o.window.EKO_LAYOUTS['marsa-overview'].widgets.find(w => w.id === 'panel').type](E2)
  const health = () => { E2.state.dcDhTab = 'hall'; return W('dc-health') }
  return { ...o, E2, fire, typed, cap: () => W('dc-capacity'), power: () => W('dc-power'), health, ov }
}
const ahDlg = h => cdText((h.match(/<div class="dcAhOv"[\s\S]*?<\/div><\/div><\/div>(?=<|$)/) || h.match(/<div class="dcAhOv"[\s\S]*$/) || [''])[0])
const ahAdd = (d, name = 'Data Hall 3', kw = '1000', tplKey = 'h2e') => {
  d.fire('dcAhOpen'); if (tplKey === 'pod') d.fire('dcAhTpl', { v: 'pod' })
  d.fire('dcAhStep', { v: 'next' }); d.typed.name = name; d.typed.kw = kw
  d.fire('dcAhStep', { v: 'next' }); d.fire('dcAhAdd')
}

test('Add a data hall: the button opens the dialog at step 1 with the copy template and what it carries', () => {
  const d = ahDrive(), h0 = d.cap()
  assert.match(h0, /<button type="button" class="btnG btnSm dcAhAdd" data-act="dcAhOpen">Add a data hall</)
  assert.doesNotMatch(h0, /dcAhOv/)
  d.fire('dcAhOpen')
  const h = d.cap(), t = ahDlg(h)
  assert.match(h, /role="dialog" aria-modal="true"/)
  assert.match(t, /^Add a data hall 1 Template 2 Details 3 Review × Copy of/); assert.match(h, /aria-label="Step 1 of 3"/)
  assert.match(h, /data-v="h2e"[^>]*>|aria-checked="true" data-act="dcAhTpl" data-v="h2e"/)
  assert.match(t, /Copy of Data Hall 2 East Racks, rows, sensors, alarm rules and layout of Data Hall 2 East/)
  assert.match(t, /Assets \d+ racks in \d+ rows, 1 supply air unit, 2 PDUs, 2 UPS/)
  assert.match(t, /Points per rack 6: inlet top, mid and bottom, outlet, strips A and B/)
  assert.match(t, /Alarm rules Rack inlet above 27 °C \(recommended\); Rack inlet above 32 °C \(allowable\); Supply air above 21 °C; Sensor not reporting/)
  assert.match(t, /Points it adds 534 points/)
  assert.match(h, /data-act="dcAhX"/)
})

test('Add a data hall: the pod template is labelled illustrative and counts its own points', () => {
  const d = ahDrive(); d.fire('dcAhOpen'); d.fire('dcAhTpl', { v: 'pod' })
  const t = ahDlg(d.cap())
  assert.match(t, /Liquid cooled pod template illustrative/)
  assert.match(t, /Assets 8 racks in 1 row, 2 CDUs, the row manifold, 2 PDUs, 2 UPS/)
  assert.match(t, /Points per rack 9: the six rack points plus flow, supply and return from the manifold/)
  assert.match(t, /Alarm rules The CDU rules of the Liquid cooling page; Sensor not reporting/)
  assert.match(t, /Points it adds 112 points/)
  assert.equal(d.E2.state.dcAh.cool, 'cdu')
})

test('Add a data hall: step 2 checks the name and the load, and keeps what was typed when going back', () => {
  const d = ahDrive(); d.fire('dcAhOpen'); d.fire('dcAhStep', { v: 'next' })
  let h = d.cap(); assert.match(h, /aria-label="Step 2 of 3"/); assert.match(h, /data-f="name"[^>]*value="Data Hall 3"/)
  assert.match(ahDlg(h), /Feeds UPS-3A and UPS-3B, new, planned/); assert.match(ahDlg(h), /Data source FIN instance FIN-H3 \(new\)/)
  d.typed.name = '   '; d.typed.kw = '1000'; d.fire('dcAhStep', { v: 'next' })
  assert.equal(d.E2.state.dcAh.step, 2); assert.match(ahDlg(d.cap()), /Enter a name/)
  d.typed.name = 'Hall X'; d.typed.kw = '50'; d.fire('dcAhStep', { v: 'next' })
  assert.equal(d.E2.state.dcAh.step, 2); assert.match(ahDlg(d.cap()), /Enter a design load from 100 to 5,000 kW/)
  d.typed.kw = '5001'; d.fire('dcAhStep', { v: 'next' }); assert.equal(d.E2.state.dcAh.step, 2)
  d.typed.kw = '1,000'; d.fire('dcAhStep', { v: 'next' }); assert.equal(d.E2.state.dcAh.step, 3); assert.equal(d.E2.state.dcAh.kw, 1000)
  d.fire('dcAhStep', { v: 'back' }); assert.equal(d.E2.state.dcAh.step, 2); assert.match(d.cap(), /data-f="name"[^>]*value="Hall X"/)
  d.fire('dcAhCool', { v: 'cdu' }); assert.equal(d.E2.state.dcAh.cool, 'cdu'); assert.equal(d.E2.state.dcAh.name, 'Hall X')
  d.typed.kw = '٢٥٠٠'; d.fire('dcAhStep', { v: 'next' }); assert.equal(d.E2.state.dcAh.kw, 2500)
})

test('Add a data hall: the Review is a Scenario result with the plant checks, neutral and in figures', () => {
  const d = ahDrive(); d.fire('dcAhOpen'); d.fire('dcAhStep', { v: 'next' }); d.typed.name = 'Data Hall 3'; d.typed.kw = '1000'; d.fire('dcAhStep', { v: 'next' })
  const h = d.cap(), t = ahDlg(h)
  assert.match(h, /aria-label="Step 3 of 3"/); assert.match(t, /^Add a data hall 1 Template 2 Details 3 Review × Scenario result/)
  assert.match(t, /Scenario result · Data Hall 3, 1,000 kW design IT, added to the site design: none of the 4 checks over the limit, 2 not checked · calculated \d\d:\d\d/)
  assert.match(t, /Generators At the limit: no spare set at design 12 sets needed at design \(7,750 kW over 650 kW\) of 12 installed, N\+0/)
  assert.match(t, /Chillers Near the limit 5 needed at 46 °C \(5,440 kW over 1,215 kW a chiller\) of 6 installed, N\+1/)
  assert.match(t, /New UPS pair Not checked UPS-3A and UPS-3B: no rating yet/)
  assert.match(t, /Upstream path Not checked switchboard section and transfer switch for UPS-3A and UPS-3B: to design/)
  assert.match(t, /Not checked here: the utility supply and the fuel autonomy at design\./)
  assert.doesNotMatch(t, /Finding \(not an alarm\)/)
  assert.match(t, /Phased view Stage Site design IT Design facility load Generators Chillers Now 4,000 kW 6,200 kW Spare at design Spare at design With Data Hall 3 5,000 kW 7,750 kW At the limit: no spare set at design Near the limit/)
  assert.match(t, /What will appear, and where Data Hall 3 · Copy of Data Hall 2 East · Chilled water loop/)
  assert.match(t, /Capacity: its row, 1,000 kW design and 0 kW used; the site design total 5\.0 MW/)
  assert.match(t, /Data health: FIN-H3 \(new\) for this hall, 534 points expected, 0 reporting/)
  assert.match(t, /Kept on this page for the demo/)
  assert.doesNotMatch((h.match(/<div class="dcAhOv"[\s\S]*$/) || [''])[0], /data-sev=/)
  assert.match(h, /data-act="dcAhAdd"[^>]*>Add hall \(demo\)</)
  // a hall too big for the plant: over the limit, the finding names it, still no alarm colour
  d.fire('dcAhStep', { v: 'back' }); d.typed.kw = '2000'; d.fire('dcAhStep', { v: 'next' })
  const t2 = ahDlg(d.cap())
  assert.match(t2, /added to the site design: 1 of 4 checks over the limit, 2 not checked/)
  assert.match(t2, /Finding \(not an alarm\) · 1 of 2 site plant checks over the limit at design with Data Hall 3/)
  assert.match(t2, /Generators Over the limit 15 sets needed at design \(9,300 kW over 650 kW\) of 12 installed, 3 short/)
  assert.match(t2, /Chillers At the limit: no spare chiller at design 6 needed at 46 °C/)
})

test('Add a data hall: the pod template says the liquid share is not taken off the chillers check', () => {
  const d = ahDrive(); d.fire('dcAhOpen'); d.fire('dcAhTpl', { v: 'pod' }); d.fire('dcAhStep', { v: 'next' }); d.typed.name = 'Pod hall'; d.typed.kw = '1000'; d.fire('dcAhStep', { v: 'next' })
  const h = d.cap(); assert.match(h, /For the liquid cooled template the share that goes to liquid is not taken off here \(to confirm\)/)
  assert.match(ahDlg(h), /Pod hall · Liquid cooled pod template · CDU \(liquid\)/); assert.match(ahDlg(h), /112 points expected/)
})

test('Add a data hall: adding it shows one named hall on Capacity, Overview, Power chain and Data health', () => {
  const d = ahDrive(); ahAdd(d)
  assert.equal(d.E2.state.dcAh, null); assert.equal(d.E2.state.dcHall.name, 'Data Hall 3'); assert.equal(d.E2.state.dcHall.pts, 534)
  const cap = d.cap(), line = cdText((cap.match(/<div class="dcCpAdd">[\s\S]*?<\/div>/) || [''])[0])
  assert.doesNotMatch(cap, /dcAhOv/)
  assert.match(line, /Data Hall 3 demo added from "Copy of Data Hall 2 East" on \d+ \w+; FIN-H3 \(new\); no live data yet · Site design with the new hall: 5\.0 MW · Site plant check: none of 2 over the limit Remove the demo hall/)
  assert.match(cdText(cap), /plan limit 4\.0 MW · design 5\.0 MW · includes 1 planned hall/)
  assert.match(cdText(cap), /Data Hall 3 commissioning 0 \/ 1,000 \(0%\) no data 0 \/ 85 no data no data no data no data/)
  const ov = d.ov(), card = cdText((ov.match(/<div class="dcHall dcAhHall"[\s\S]*?<\/button>/) || [''])[0])
  assert.match(card, /Data Hall 3 No data · 1,000 kW design planned Commissioning, no live data yet/)
  assert.match(ov, /data-act="goSub" data-mod="datacentre" data-sub="capacity" data-page="dc-capacity"/)
  const pc = d.power(), strip = cdText((pc.match(/<div class="dcAhPc"[\s\S]*?<\/div>/) || [''])[0])
  assert.match(strip, /Planned: Data Hall 3 \(demo hall\) ATS-A UPS-3A planned PDU-H3E-A planned ATS-B UPS-3B planned PDU-H3E-B planned/)
  assert.match(pc, /title="Planned, drawn dashed: not in service, no readings"/)
  assert.match(cdText(d.health()), /Data Hall 3 planned FIN-H3 \(new\) 534 \/ 0/)
  // the Single line tab and the other pages are untouched by the strip
  d.E2.state.dcPcTab = 'single'; assert.doesNotMatch(d.power(), /dcAhPc/)
})

test('Add a data hall: with no hall, no other page changes', () => {
  const d = ahDrive()
  assert.doesNotMatch(d.ov(), /dcAhHall/); assert.doesNotMatch(d.power(), /dcAhPc/); assert.doesNotMatch(d.health(), /FIN-H3/)
  assert.doesNotMatch(cdText(d.cap()), /includes 1 planned hall|commissioning/)
  assert.match(cdText(d.cap()), /plan limit 3\.2 MW · design 4\.0 MW/)
})

test('Add a data hall: Remove asks once, then takes the hall off every page; the check can be reopened and read', () => {
  const d = ahDrive(); ahAdd(d, 'Hall Z', '1200')
  d.fire('dcAhCheck'); let h = d.cap(); assert.equal(d.E2.state.dcAh.view, true)
  assert.match(ahDlg(h), /^Add a data hall × Scenario result · Hall Z, 1,200 kW design IT/)
  assert.doesNotMatch(h, /data-act="dcAhAdd"|data-act="dcAhStep"/); assert.match(h, /data-act="dcAhX" data-focus="1">Close</); assert.doesNotMatch(ahDlg(h), /What will appear, and where/)
  d.fire('dcAhX'); assert.equal(d.E2.state.dcAh, null); assert.ok(d.E2.state.dcHall)
  d.fire('dcAhRm'); h = d.cap()
  assert.match(cdText(h), /Remove Hall Z\? It is kept on this page; nothing else changes\. Remove Keep it/); assert.ok(d.E2.state.dcHall)
  d.fire('dcAhRmNo'); assert.ok(d.E2.state.dcHall); assert.doesNotMatch(d.cap(), /dcAhAsk/)
  d.fire('dcAhRm'); d.fire('dcAhRmGo')
  assert.equal(d.E2.state.dcHall, null); assert.match(d.cap(), /data-act="dcAhOpen"/)
  assert.doesNotMatch(d.ov(), /dcAhHall/); assert.doesNotMatch(d.power(), /dcAhPc/); assert.doesNotMatch(d.health(), /FIN-H3/)
  d.fire('dcAhRm'); assert.equal(d.E2.state.dcAhRm, true); d.fire('dcAhOpen'); assert.equal(d.E2.state.dcAh.step, 1)
})

test('Add a data hall: a closed dialog, a stray step or a project without the module does nothing', () => {
  const d = ahDrive()
  d.fire('dcAhStep', { v: 'next' }); d.fire('dcAhTpl', { v: 'pod' }); d.fire('dcAhAdd'); d.fire('dcAhCool', { v: 'cdu' })
  assert.equal(d.E2.state.dcHall, undefined); assert.ok(!d.E2.state.dcAh)
  d.fire('dcAhOpen'); d.fire('dcAhAdd'); assert.equal(d.E2.state.dcHall, undefined)   // not on the Review yet
  d.fire('dcAhX'); assert.equal(d.E2.state.dcAh, null)
  const AH = d.window.EKO_DC_AH, none = { ...d.E2, data: {} }
  assert.equal(AH.on(none), false); assert.equal(AH.dialog(none), ''); assert.equal(AH.bar(none), ''); assert.equal(AH.ovCard(none), ''); assert.equal(AH.strip(none), '')
})

test('Add a data hall: no banned wording, no raw keys, no alarm colour, in English and Arabic', () => {
  const BANNED = [/\bfirst\b/i, /\bonly\b/i, /\bunique\b/i, /\bpredict/i, /\bprevent/i, /\bcost\b/i, /root cause/i, /[–—!]/, /الوحيد|فريد من نوعه|تكلفة/, /NaN|undefined|dc\.ah\.|\{\w+\}|\*\*|\bJ2\b|khazna|siemens|vertiv|schneider/i]
  for (const lang of ['en', 'ar']) {
    const d = ahDrive(lang), seen = []
    d.fire('dcAhOpen'); seen.push(ahDlg(d.cap()))
    d.fire('dcAhTpl', { v: 'pod' }); seen.push(ahDlg(d.cap())); d.fire('dcAhTpl', { v: 'h2e' })
    d.fire('dcAhStep', { v: 'next' }); seen.push(ahDlg(d.cap()))
    d.typed.name = ''; d.fire('dcAhStep', { v: 'next' }); seen.push(ahDlg(d.cap()))
    d.typed.name = 'Data Hall 3'; d.typed.kw = '40'; d.fire('dcAhStep', { v: 'next' }); seen.push(ahDlg(d.cap()))
    for (const kw of ['1000', '3000']) { d.typed.kw = kw; d.fire('dcAhStep', { v: 'next' }); seen.push(ahDlg(d.cap()) + ' ' + pops((d.cap().match(/<div class="dcAhOv"[\s\S]*$/) || [''])[0]).join(' ')); d.fire('dcAhStep', { v: 'back' }) }
    d.typed.kw = '1000'; d.fire('dcAhStep', { v: 'next' }); d.fire('dcAhAdd')
    d.fire('dcAhRm'); const AH = d.window.EKO_DC_AH, bar = AH.bar(d.E2), card = AH.ovCard(d.E2)
    seen.push(cdText(bar) + ' ' + pops(bar).join(' '), cdText(card) + ' ' + pops(card).join(' '), cdText(AH.strip(d.E2)), cdText(AH.dhRow(d.E2)), cdText(AH.row(d.E2)))
    d.fire('dcAhRmNo'); d.fire('dcAhCheck'); seen.push(ahDlg(d.cap()))
    for (const s of seen) for (const re of BANNED) assert.doesNotMatch(s.replace(/feed only/g, 'feed').replace(/ ! /g, ' '), re, lang + ' ' + re)
    const dlgHtml = (d.cap().match(/<div class="dcAhOv"[\s\S]*$/) || [''])[0]; assert.doesNotMatch(dlgHtml, /data-sev=/)
    if (lang === 'ar') { assert.match(seen[0], /^إضافة قاعة بيانات 1 القالب 2 التفاصيل 3 المراجعة/); assert.match(seen[seen.length - 1], /نتيجة السيناريو/); assert.match(seen[seen.length - 5], /قيد التشغيل التجريبي/) }
  }
})

/* ---- CFD as a page of its own ---- */
function cfdPage(lang = 'en', state = {}) {
  const o = overview('demo', lang)
  popStub(o.window)
  const E2 = { ...o.E, state: { ...state }, go: (...a) => { E2.went = a }, set(p) { Object.assign(this.state, p) } }
  o.window.EKO = E2
  const fire = (act, data = {}) => o.window.EKO_PLUGIN_ACTS[act]({ dataset: data, closest: () => null })
  const html = () => o.window.EKO_P.WIDGETS[o.window.EKO_LAYOUTS['dc-cfd'].widgets[0].type](E2)
  return { ...o, E2, fire, html }
}

test('CFD page: a menu entry between KPIs and Correlation, with its own page and words in both languages', () => {
  const o = overview('demo'), sub = o.window.EKO_LAYOUTS && Object.keys(o.window.EKO_LAYOUTS).includes('dc-cfd')
  assert.ok(sub, 'dc-cfd layout')
  const ids = M.pluginModule('datacentre').subpages.map(s => s.id)
  assert.equal(ids.indexOf('cfd'), ids.indexOf('kpi') + 1)
  assert.equal(o.window.EKO_I18N.en['dc.nav.cfd'], 'CFD'); assert.equal(o.window.EKO_I18N.ar['dc.nav.cfd'], 'CFD')
})

test('CFD page: headline, scenarios, row table with Open in Thermal, folded list, pictures and plane', () => {
  const d = cfdPage(), h = d.html(), t = cdText(h)
  assert.match(t, /^CFD study, Data Hall 2 East: modelled, not a reading /)
  assert.doesNotMatch(h, /data-act="dcCfdClose"|Colour the racks by|data-act="dcCfdSrc"/, 'no panel back chip or colour switch on the page')
  assert.match(t, /Scenarios, Data Hall 2 East Model v1 Coarse model for comparing scenarios; not calibrated against this room\./)
  assert.match(t, /Base run, the readings at \d\d:\d\d/); assert.match(t, /Row E at 8\.0 kW a rack/)
  assert.match(t, /Runs are off in this demo; the stored results are shown\./)
  assert.match(t, /Row E, Data Hall 2 East: measured and modelled inlet, °C Row D Row E Row F Rack Measured top Modelled top Modelled bottom Difference, K Open in Thermal/)
  assert.ok((h.match(/class="dcCfdOpen" data-act="dcCfdRack"/g) || []).length >= 10, 'one Open in Thermal a rack')
  assert.match(t, /Measured against modelled \d+ racks over 3 K · as measured at \d\d:\d\d/)
  assert.match(t, /Pictures of the air/); assert.match(t, /Air paths/); assert.match(t, /Modelled air temperature, 1\.8 m/)
  assert.ok(h.indexOf('dcCfdTv') > h.indexOf('dcCfdScs') && h.indexOf('Pictures of the air') > h.indexOf('dcCfdTv'), 'order: scenarios, table and list, pictures')
  assert.doesNotMatch(h, /data-sev=|dcCfdOv/)
})

test('CFD page: the choices share the panel state, a picture opens large, a rack opens in Thermal with a way back', () => {
  const d = cfdPage()
  d.fire('dcCfdScn', { v: 'row' }); d.fire('dcCfdRow', { v: 'F' }); d.fire('dcCfdVs')
  let h = d.html(), t = cdText(h)
  assert.equal(d.E2.state.dcCfdScn, 'row'); assert.match(t, /Row F, Data Hall 2 East: measured and modelled inlet/)
  assert.match(h, /data-act="dcCfdScn" data-v="row" aria-pressed="true"/); assert.match(h, /aria-expanded="true"/)
  d.fire('dcCfdPic', { v: 'streamlines' }); h = d.html()
  assert.match(h, /class="dcCfdOv"[\s\S]*role="dialog" aria-modal="true"/); assert.match(h, /cfd\/row\/streamlines\.png/)
  d.fire('dcCfdPic', { v: '' }); assert.doesNotMatch(d.html(), /dcCfdOv/)
  d.E2.state.pageId = 'dc-cfd'; d.fire('dcCfdPic', { v: 'slice' })
  d.fire('dcCfdRack', { v: 'RK-DC-H2-F07' })
  const S = d.E2.state
  assert.deepEqual([S.dcHall, S.dcRow, S.dcRack, S.dcThFrom, S.dcCfd, S.dcCfdPic], ['H2E', 'F', 'RK-DC-H2-F07', 'cfd', false, null])
  assert.deepEqual(d.E2.went, ['dc-thermal', 'datacentre', 'thermal'])
})

test('CFD page: Arabic has every word, no raw keys, and no banned wording or alarm colour in English or Arabic', () => {
  const BANNED = [/\bfirst\b/i, /\bunique\b/i, /\bpredict/i, /\bprevent/i, /root cause/i, /!/, /NaN|undefined|dc\.cfd\.|dc\.nav\.|\{\w+\}|\*\*|\bJ2\b|khazna|siemens|vertiv|schneider|openfoam/i]
  for (const lang of ['en', 'ar']) {
    const d = cfdPage(lang); d.fire('dcCfdVs'); d.fire('dcCfdPic', { v: 'iso27' })
    const h = d.html(), t = cdText(h) + ' ' + pops(h).join(' ')
    for (const re of BANNED) assert.doesNotMatch(t, re, lang + ' ' + re)
    assert.doesNotMatch(h, /data-sev=/)
    if (lang === 'ar') { assert.match(t, /^دراسة CFD، .+: مُحاكاة، وليست قراءة/); assert.match(t, /فتح في الحرارة/); assert.match(t, /المقيس مقابل المُحاكى/) }
  }
})

/* Replay on the Power chain: the Single line and Power events tabs play the 2h power event step by step */
function rpDrive(lang = 'en') {
  const d = wiDrive(lang)
  d.window.document = { getElementById: () => null, getElementsByTagName: () => [], querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ dataset: {}, remove() {} }), addEventListener() {} }
  d.window.setInterval = () => 1
  d.window.clearInterval = () => {}
  d.E2.set = function (p) { Object.assign(this.state, p) }
  d.E2.state.pageId = 'dc-power'
  d.E2.nowMs = d.E.nowMs
  const rp = d.window.EKO_DC_RP
  const go = (n) => { d.E2.set({ dcPcTab: 'events' }); d.fire('dcRpStart', { v: 'chain' }); for (let i = 0; i < n; i++) d.fire('dcRp', { v: 'next' }) }
  return { ...d, rp, go }
}

test('Replay: starting it on Power events opens the bar at step 0 and the Single line start button is on its tab', () => {
  const { E2, fire, html, rp } = rpDrive()
  E2.set({ dcPcTab: 'single' })
  assert.match(html(), /data-act="dcRpStart" data-v="sl"/, 'the Single line has a replay start button')
  E2.set({ dcPcTab: 'events' })
  assert.match(html(), /data-act="dcRpStart" data-v="events"/, 'the events tab has one too')
  fire('dcRpStart', { v: 'chain' })
  assert.equal(E2.state.dcRp, 1); assert.equal(E2.state.dcPcTab, 'events')
  const h = html()
  assert.match(h, /class="dcRp"/); assert.match(h, /Step 0 of 10|0 of 10/); assert.equal((h.match(/class="dcRpStp"/g) || []).length, 10, 'ten step chips')
  assert.equal(rp.state(E2).util, 'on'); assert.equal(rp.state(E2).gen, 'standby')
})

test('Replay: the steps move the utility, the generators, the transfer switches and the UPS in order, and the last step is paused', () => {
  const { E2, fire, go, rp } = rpDrive(); go(0)
  const at = n => { fire('dcRp', { v: 's' + n }); return rp.state(E2) }
  assert.deepEqual([at(1).util, at(1).ats], ['lost', 'none'], 'step 1: the utility is lost, no source on the switches')
  assert.equal(at(2).ups, 'batt', 'the UPS is on battery'); assert.equal(at(3).gen, 'start'); assert.equal(at(4).gen, 'run')
  assert.deepEqual([at(5).ats, at(5).gen], ['gen', 'carry'], 'transferred to the generators')
  assert.equal(at(6).ups, 'batt'); assert.equal(at(7).ups, 'mains', 'the UPS is back on mains at step 7'); assert.equal(at(8).util, 'back'); assert.equal(at(9).ats, 'util')
  assert.deepEqual([at(10).gen, at(10).util], ['standby', 'on'])
  assert.ok(at(1).T < at(5).T && at(5).T < at(10).T, 'the clock goes forward')
  assert.ok(at(3).battMin >= 0)
})

test('Replay: a line takes its source from the position: dead with no source, generator after the transfer, battery under the UPS', () => {
  const { E2, fire, go, rp } = rpDrive(); go(0)
  const S = n => { fire('dcRp', { v: 's' + n }); return rp.state(E2) }
  assert.equal(rp.flow(S(0), 'UTIL-01>ATS-A'), 'util'); assert.equal(rp.flow(S(1), 'UTIL-01>ATS-A'), '')
  assert.equal(rp.flow(S(1), 'ATS-A>UPS-1A'), '', 'no source on the switch, so none after it')
  assert.equal(rp.flow(S(5), 'GEN>ATS-A'), 'gen'); assert.equal(rp.flow(S(5), 'ATS-A>UPS-1A'), 'gen')
  assert.equal(rp.flow(S(2), 'UPS-1A>PDU-H1W-A'), 'batt'); assert.equal(rp.flow(S(1), '', 'mv'), '')
  assert.equal(rp.flow(S(4), '', 'gen'), 'gen'); assert.equal(rp.flow(S(0), '', 'gen'), '')
  assert.match(rp.flowAttr(S(5), 'GEN>ATS-A'), /data-live="1" data-src="gen"/); assert.match(rp.flowAttr(S(1), 'UTIL-01>ATS-A'), /data-live="0"/)
  assert.match(rp.flowAttr(S(0), 'UTIL-01>ATS-A', '', true), /data-live="0"/, 'a line that is dead on its own stays dead')
})

test('Replay: the Power chain tiles and the ladder rows carry the step, and the Single line draws the same replay', () => {
  const { E2, fire, go, html, rp } = rpDrive(); go(5)
  assert.equal(E2.state.dcRp, 1)
  let h = html(); assert.match(h, /data-live="0"/); assert.match(h, /data-live="1"/)
  E2.set({ dcPcTab: 'single' }); h = html()
  assert.doesNotMatch(h, /NaN|undefined/, 'the PDU in its planned work has no load figure: its work order stands there')
  assert.match(h, /class="dcRp"/, 'the bar is on the Single line too'); assert.match(h, /data-live="1"/)
  E2.set({ dcPcTab: 'events' }); h = html()
  assert.ok(/data-rp="cur"/.test(h) && /data-rp="done"/.test(h) && /data-rp="next"/.test(h), 'the ladder shows the step, the done and the next')
  assert.equal(rp.rowAttr(E2, 4), ' data-rp="cur"')
})

test('Replay: Previous, Next and Restart stay inside the ten steps, Pause and Play toggle, Exit ends it', () => {
  const { E2, fire, go, html, rp } = rpDrive(); go(0)
  fire('dcRp', { v: 'prev' }); assert.equal(rp.state(E2).n, 0, 'not below 0')
  for (let i = 0; i < 14; i++) fire('dcRp', { v: 'next' })
  assert.equal(rp.state(E2).n, 10, 'not above 10')
  assert.match(html(), /<button[^>]*data-v="next"[^>]*disabled/, 'Next is off at the end')
  fire('dcRp', { v: 'restart' }); assert.equal(rp.state(E2).n, 0)
  fire('dcRp', { v: 'pause' }); assert.match(html(), /data-paused="1"/)
  fire('dcRp', { v: 'resume' }); assert.match(html(), /data-paused="0"/)
  fire('dcRpMin'); assert.match(html(), /data-min="1"/); fire('dcRpMin'); assert.match(html(), /data-min="0"/)
  fire('dcRp', { v: 'back' }); assert.ok(!E2.state.dcRp); assert.equal(rp.state(E2), null); assert.doesNotMatch(html(), /class="dcRp"/)
})

test('Replay: leaving the Power chain page or its other tabs ends it, and a node press while it runs leaves no card', () => {
  const { window, E2, fire, go, rp } = rpDrive(); go(3)
  window.EKO_PLUGIN_AFTER(E2); assert.equal(E2.state.dcRp, 1, 'on the events tab it stays')
  E2.state.dcPcTab = 'chain'; window.EKO_PLUGIN_AFTER(E2); assert.ok(!E2.state.dcRp, 'the Power chain tab ends it')
  go(3); E2.state.pageId = 'dc-capacity'; window.EKO_PLUGIN_AFTER(E2); assert.ok(!E2.state.dcRp, 'another page ends it')
  assert.equal(rp.state(E2), null); fire('dcRp', { v: 'next' }); assert.equal(rp.state(E2), null, 'a press after it ended does nothing')
})

test('Replay: the bar, the chips and the lines have words in English and Arabic, no raw keys, no banned wording', () => {
  for (const lang of ['en', 'ar']) {
    const { E2, fire, go, html, window } = rpDrive(lang); go(5)
    const t = cdText(html())
    assert.doesNotMatch(t, /dc\.rp\.|dc\.pc\.|undefined|\[object/, lang + ': no raw keys')
    assert.doesNotMatch(t, /\b(tbd|todo|lorem)\b/i)
    if (lang === 'ar') assert.match(t, /[؀-ۿ]/, 'Arabic text')
    const r = window.EKO_DC_RP
    assert.ok(r.bar(E2).length > 100 && r.mode(E2).length > 20)
  }
})

test('Schematic: Replay on Power events opens the Power events replay, and Back to Schematic comes home', () => {
  const d = rpDrive()
  const sc = d.schemAt({})
  assert.match(sc, /<button type="button" class="btnG btnSm" data-act="dcScRp">Replay on Power events<\/button>/, 'the link is a live button')
  assert.doesNotMatch(sc, /disabled[^>]*>Replay on Power events/)
  let to = null; d.E2.go = (...a) => { to = a; d.E2.state.pageId = a[0] }
  d.fire('dcScRp')
  assert.deepEqual(to, ['dc-power', 'datacentre', 'power'])
  assert.equal(d.E2.state.dcRp, 1, 'the replay runs'); assert.equal(d.E2.state.dcPcTab, 'events'); assert.equal(d.E2.state.dcPcFrom, 'schem')
  assert.match(d.html(), /data-act="dcPcBack"[^>]*>[\s\S]*?Back to Schematic</)
  d.fire('dcPcBack')
  assert.deepEqual(to, ['dc-schem', 'datacentre', 'schem']); assert.equal(d.E2.state.dcPcFrom, null)
  d.window.EKO_PLUGIN_AFTER(d.E2); assert.ok(!d.E2.state.dcRp, 'leaving the page ends the replay')
  const ar = rpDrive('ar'); assert.match(ar.schemAt({}), /data-act="dcScRp">إعادة العرض في أحداث الطاقة</)
})

test('What happened: the power answer has a Seconds | Milliseconds switch and live Replay, Export CSV and Printable page buttons', () => {
  const { press, html } = happened()
  press('dcWhOpen')
  assert.match(html(), /<div class="dcWhActs"><span class="dcSerSw"[\s\S]*?data-act="dcMs" data-v="0" aria-pressed="true"[^>]*>Seconds<[\s\S]*?data-act="dcMs" data-v="1" aria-pressed="false"[^>]*>Milliseconds</)
  assert.match(html(), /<button type="button" class="btnG btnSm" data-act="dcWhReplay">Replay this window<\/button><button[^>]*data-act="dcWhCsv">Export CSV<\/button><button[^>]*data-act="dcWhPrint">Printable page<\/button>/)
  assert.doesNotMatch(html(), /disabled/, 'no button is switched off')
  press('dcWhClose'); press('dcWhOpen', { asset: 'FAN-DC-RF-07' })
  assert.doesNotMatch(html(), /dcSerSw/, 'a unit has no time stamp switch')
  assert.match(html(), /data-act="dcWhTrends">Open trends</)
})

test('What happened: Milliseconds takes the recorder stamps, adds its rows and says what the 1 ms stamps order', () => {
  const { window, press, text } = happened()
  press('dcWhOpen')
  assert.doesNotMatch(text(), /Recorder clock/)
  press('dcMs', { v: '1' }); assert.equal(window.EKO.state.dcMs, true)
  assert.match(text(), /Recorder clock: GPS master, IEEE 1588 \(assumed in this demo\)/)
  assert.match(text(), /the recorder puts them 53 ms apart, so their order holds/)
  assert.match(text(), /\d\d:\d\d:04\.012 Incomer undervoltage pickup \(27\) UTIL-01 EPMS · recorder, 1 ms/)
  assert.match(text(), /\d\d:\d\d:04\.046 Utility supply lost \(undervoltage\)/, 'the ladder record takes its main recorder stamp')
  press('dcMs', { v: '0' }); assert.doesNotMatch(text(), /04\.046|Recorder clock/)
})

test('What happened: the Power events ladder shows the recorder rows in Milliseconds, with each time source', () => {
  const { powerAt } = overview('demo')
  const sec = powerAt({ dcPcTab: 'events' }), ms = powerAt({ dcPcTab: 'events', dcMs: true })
  assert.match(sec, /data-act="dcMs" data-v="0" aria-pressed="true"/); assert.doesNotMatch(sec, /dcSerT/)
  assert.match(ms, /dcSerT/); assert.equal((ms.match(/class="dcSerRow"/g) || []).length, 12, 'the twelve recorder rows')
  assert.equal((ms.match(/class="dcSerDev"/g) || []).length, 10, 'one device record a step')
  assert.match(ms, /Recorder \(SER\) · 1 ms/); assert.match(ms, /Device clock · 1 s/); assert.match(ms, /Switch state, derived/)
  assert.match(ms, /<td class="dcMono">\d\d:\d\d:04\.046<\/td>/)
})

test('What happened: Export CSV has every record with its time quality, the window, the brackets, the chains and what is not known', async () => {
  const { window, press } = happened(), got = []
  window.Blob = Blob; window.EKO_RX = { download: (blob, name) => got.push([blob, name]) }
  press('dcWhOpen'); press('dcWhCsv')
  assert.equal(got.length, 1); assert.equal(got[0][1], 'what-happened.csv')
  const csv = (await got[0][0].text()).replace(/^\ufeff/, '').split('\r\n')
  assert.equal(csv[0], 'id,time,event,asset,source,kind,time quality,uncertainty s,person,on this path,value,limit')
  assert.ok(csv.some(r => /^"l-lost","\d{4}-\d\d-\d\dT[\d:]+[+-]\d\d:\d\d","Utility supply lost \(undervoltage\)","UTIL-01","EPMS","state","device time, 1 s","1","no","yes"/.test(r)))
  assert.ok(csv.some(r => /^"window",/.test(r))); assert.ok(csv.some(r => /^"possible chain","l-lost"/.test(r))); assert.ok(csv.some(r => /^"not known",/.test(r)))
  press('dcMs', { v: '1' }); press('dcWhCsv')
  const ms = (await got[1][0].text()).split('\r\n')
  assert.ok(ms.some(r => /^"SER-2"|^"l-lost","[^"]*T[\d:]+\.046[+-]/.test(r)), 'the recorder stamps keep their milliseconds')
})

test('What happened: Printable page hands every part of the answer to the print path, without buttons, in English and Arabic', () => {
  for (const lang of ['en', 'ar']) {
    const { window, press } = happened(lang), got = []
    window.EKO_RX = { printHtml: (E, o) => got.push(o) }
    press('dcWhOpen'); press('dcWhPrint')
    assert.equal(got.length, 1); assert.equal(got[0].lang, lang); assert.equal(got[0].id, 'what-happened')
    assert.doesNotMatch(got[0].html, /<button/); assert.match(got[0].html, new RegExp(`dir="${lang === 'ar' ? 'rtl' : 'ltr'}"`))
    assert.match(got[0].html, lang === 'en' ? /What happened: evidence based reconstruction/ : /ماذا حدث: إعادة بناء قائمة على الأدلة/)
    assert.ok((got[0].html.match(/<h2>/g) || []).length === 4, 'the four parts')
    assert.doesNotMatch(got[0].html, /dc\.wh\.|undefined/)
  }
})

test('What happened: Replay this window opens the Power events replay with Back to answer, and coming back ends it', () => {
  const { window, press, html } = happened()
  window.setInterval = () => 1; window.clearInterval = () => {}
  press('dcWhOpen'); press('dcWhReplay')
  assert.equal(window.EKO.state.pageId, 'dc-power'); assert.equal(window.EKO.state.dcPcTab, 'events'); assert.equal(window.EKO.state.dcRp, 1)
  assert.equal(html(), '', 'the panel is put away')
  assert.match(window.document.els.dcWhRet.innerHTML, /data-act="dcWhBack"/)
  press('dcWhBack')
  assert.ok(!window.EKO.state.dcRp, 'the replay ends'); assert.match(html(), /dcWhB/, 'the answer is back')
})

// The dashboard's scripts run again on every rebuild (closed and reopened, a mode change, an applied preset), over new words,
// new pages and no plug-in actions. The module must come back whole: its Thermal words and the rack press included.
test('a rebuilt dashboard gets the Thermal rack words, actions and widgets again', () => {
  const window = {
    EKO_I18N: { en: {}, ar: {} }, EKO_P: { WIDGETS: {} }, EKO_C: { esc: String },
    INJECTED_PROJECT_CONFIG: { dashboard: { template: 'datacentre', mode: 'demo', modules: ['overview', 'datacentre'] } },
  }
  window.window = window
  const context = vm.createContext(window)
  const run = file => vm.runInContext(fs.readFileSync(root + file, 'utf8'), context, { filename: file })
  const load = () => {
    run('static/dashboard/js/layouts/nav.js')
    for (const script of M.pluginModule('datacentre').scripts) run(script.slice(1))
  }
  load()
  assert.equal(window.EKO_I18N.en['dc.thr.room'], 'Room / POD')
  assert.equal(typeof window.EKO_PLUGIN_ACTS.dcRack, 'function')
  // what the app does between two loads: en.js and ar.js and archetypes.js start over, and the module's actions leave
  window.EKO_I18N = { en: {}, ar: {} }
  window.EKO_P = { WIDGETS: {} }
  delete window.EKO_LAYOUTS
  delete window.EKO_PLUGIN_ACTS
  load()
  for (const lang of ['en', 'ar']) {
    for (const key of ['dc.thr.room', 'dc.thr.allRooms', 'dc.thr.cfd', 'dc.thr.feedChip', 'dc.thr.room1', 'dc.thr.sync', 'dc.thr.lgHall'])
      assert.ok(window.EKO_I18N[lang][key], lang + ' ' + key)
  }
  for (const act of ['dcRack', 'dcRkBack', 'dcRkTrace', 'dcRkOpen', 'dcCfdOpen'])
    assert.equal(typeof window.EKO_PLUGIN_ACTS[act], 'function', act)
  assert.equal(typeof window.EKO_P.WIDGETS.dcThermalPanel, 'function')
})

test('the Data Centre template ticks only the data centre subpages of Systems, Assets and Security; the others can be ticked', () => {
  const subs = extra => M.resolveDashboardSetup(settings('datacentre', extra)).subpages.filter(id => !id.startsWith('datacentre.'))
  assert.deepEqual(subs().sort(), ['assets.reg', 'security.evac', 'systems.data', 'systems.electrical'])
  assert.ok(subs({ subpages: { 'systems.hvac': true } }).includes('systems.hvac'))
  assert.ok(subs({ subpages: { 'security.cams': true } }).includes('security.cams'))
  assert.ok(!subs({ subpages: { 'systems.electrical': false } }).includes('systems.electrical'))
  // a project on another template keeps every subpage on
  const medical = M.resolveDashboardSetup(settings('medical', { modules: { security: true } })).subpages
  for (const id of ['systems.hvac', 'systems.life', 'security.cams']) assert.ok(medical.includes(id), id)
})

// Systems and Security, rendered with the shared parts stubbed
function sysAt(sub, lang = 'en', state = {}) {
  const o = overview('demo', lang), { window } = o
  Object.assign(window.EKO_C, { kpiAttrs: id => ` data-k="${id}"`, icon: () => '' })
  const esc = v => String(v)
  window.EKO_A = { systemsSummary: E => '<div class="sysgroups">' + E.data.systems.groups.map(g => esc(g.labelEn) + ' ' + E.data.alarms.filter(a => g.sysKey.includes(a.sys)).length + ' ' +
    g.cards.map(c => [c.labelEn, c.v || c.val || c.pct, c.u, c.capEn || c.wordEn, c.chipEn].filter(Boolean).join(' ')).join(' | ')).join(' || ') + '</div>' }
  const E = { ...o.E, state: { sub, ...state }, navName: (m, s) => s, alarmInGroup: (a, g) => g.sysKey.includes(a.sys) }
  const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  return { ...o, sum: text(window.EKO_P.WIDGETS.dcSysSummary(E)), panel: window.EKO_P.WIDGETS.dcSysPanel(E), E, text }
}

test('Demo: Systems shows the data halls and this site\'s cooling and electrical figures, without the shelved alarm', () => {
  const { sum, panel } = sysAt()
  assert.match(sum, /Data halls .*Data Hall 2 East inlet 31\.1 °C · A and B/)
  assert.match(sum, /Data Hall 1 East inlet 22\.8 °C · A only/)
  assert.match(sum, /Cooling 4 OVERALL HEALTH 87\.1 % 4 of 31 assets with an alarm \| CHILLERS 5 \/ 6 N\+1 available · 4 running 1 tripped \| ROOF FANS 19 \/ 20 1 stopped \| CHILLED WATER SUPPLY 7 /)
  assert.match(sum, /Electrical 1 OVERALL HEALTH 96\.3 % 1 of 27 assets with an alarm \| GENERATORS 12 \/ 12 /)
  assert.equal((panel.match(/class="dcSyA"/g) || []).length, 22)
  assert.doesNotMatch(panel, /ACU-DC-GF-01/)
})

test('Demo: the HVAC and Electrical subpages list their own equipment and alarms', () => {
  const open = { dcSyOpen: { ch: true, plant: true, sa: true, inc: true, ups: true, pdu: true, feeds: true } }
  const cool = sysAt('hvac', 'en', open), power = sysAt('electrical', 'en', open)
  assert.match(cool.sum, /Chillers 5 of 6 available .*CH-DC-GF-03 Tripped .*Supply header 7\.0 °C .*Data Hall 2 East 21\.8 °C · limit 21 °C/)
  assert.equal((cool.panel.match(/class="dcSyA"/g) || []).length, 4)
  assert.match(power.sum, /UTIL-01 3,454 of 6,500 kW .*UPS-2B 672 kW · 31% · battery 25 min .*PDU-H1E-B .*in its window · feed B .*Data Hall 1 East .*Feed A only/)
  assert.equal((power.panel.match(/class="dcSyA"/g) || []).length, 1)
  assert.match(sysAt('hvac', 'ar').sum, /المبردات 5 من 6 متاحة/)
  assert.match(sysAt('life').sum, /Nothing for this page in the Data Centre demo/)
})

test('Demo: Systems groups fold; one with an alarm starts open, the others keep their summary line', () => {
  const power = sysAt('electrical')
  assert.match(power.sum, /Incomer and transfer switches.*UTIL-01 3,454 of 6,500 kW/)
  assert.doesNotMatch(power.sum, /ATS-A/)
  assert.match(power.sum, /UPS systems Medium .*UPS-1A/)
  assert.match(power.sum, /PDUs Planned .*PDU-H1E-B WO-7299/)
  assert.doesNotMatch(sysAt('electrical', 'en', { dcSyOpen: { ups: false } }).sum, /UPS-1A/)
  for (const act of ['dcSyFold', 'dcSyHall']) assert.equal(typeof power.window.EKO_PLUGIN_ACTS[act], 'function', act)
})

test('Demo: a Systems alarm says who acknowledged it and when, or that nobody has, with its value and limit', () => {
  const cool = sysAt('hvac'), power = sysAt('electrical')
  assert.match(cool.text(cool.panel), /SA-H2E .*Not acknowledged in EKO +21\.8 °C, limit 21 °C/)
  assert.match(power.text(power.panel), /UPS-2B .*Acknowledged in EKO \d.* by the duty engineer/)
})

test('Demo: an alarm acknowledged on an earlier day keeps its date once the dashboard has read it', () => {
  const o = sysAt('electrical'), a = o.data.alarms.find(x => x.asset === 'UPS-2B'), atMs = Date.parse(a.ack.at)
  a.ack = { who: a.ack.who, atMs, time: 'Thu 10:33' }
  assert.doesNotMatch(o.text(o.window.EKO_P.WIDGETS.dcSysPanel(o.E)), /Thu 10:33/)
})

test('Demo: Assets and Maintenance carry this site\'s register and work orders; Security says what the model does not hold', () => {
  const { data, window, E, text } = sysAt()
  assert.equal(data.registerTotal, data.assets.length); assert.equal(data.landing.wosSynced, 7)
  assert.equal(new Set(data.assets.map(a => a.id)).size, data.assets.length, 'no equipment twice')
  const wo = data.assets.find(a => a.id === 'CH-DC-GF-03'); assert.deepEqual([wo.wos, wo.wost, wo.zone], [1, 'prog', 'Hall 1 west wall'])
  for (const o of data.maintenance.wos) assert.ok(data.assets.some(a => a.id === o.asset) && o.dueH > 0 && o.taskAr, o.id)
  assert.deepEqual([data.pm.done, data.pm.due], [90, 92])
  // Maintenance > KPIs: the asset health table's lowest eight, as the shared page scores them
  assert.equal(JSON.stringify(data.maintenance.health.weights), JSON.stringify([['alarms', 0.35], ['wos', 0.25], ['pm', 0.2], ['age', 0.2]]))
  let low, sec = window.EKO_MNT
  window.EKO_MNT = { page: own => { low = own.data.assets.filter(a => (a.alarms || []).length).map(a => [a.id, 40 * a.alarms.length * 0.35 + 30 * (a.wos || 0) * 0.25]).sort((x, y) => y[1] - x[1]).slice(0, 8).map(x => x[0]); return '' } }
  window.EKO_P.WIDGETS.dcMnt(E); window.EKO_MNT = sec
  assert.equal(low.join(), ['CH-DC-GF-03', 'CH-DC-GF-05', 'FAN-DC-RF-07', 'RK-DC-H2-E16', 'UPS-2B', 'ACU-DC-GF-01', 'RK-DC-H1-B10', 'RK-DC-H2-B12'].join())
  assert.match(text(window.EKO_P.WIDGETS.dcSecSummary(E)), /Cameras Not in this model .*Evacuation routes Not drawn/)
  assert.match(text(window.EKO_P.WIDGETS.dcEvac(E)), /Needs the architecture model/)
  assert.equal(window.EKO_LAYOUTS['sys-data'].widgets[0].type, window.EKO_LAYOUTS['dc-health'].widgets[0].type)
})

test('Live: Systems and Security stay the dashboard\'s own pages', () => {
  const { window } = overview('live')
  assert.equal(window.EKO_P.WIDGETS.dcSysSummary, undefined)
  assert.equal(window.EKO_LAYOUTS.systems, undefined)
})
