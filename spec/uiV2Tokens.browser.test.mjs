import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

// Ticket A01 (Ref 1.0 WP-BASE-02A): the new UI's tokens and compact density, behind data-ui="v2" on the dashboard container.
// Off: every project looks exactly as today. On: the laptop window (1024 to 1366 wide, or up to 768 tall) goes compact,
// a large screen and the stacked phone layout keep their sizes, light gets the D149 ground, card section titles follow K44-04.

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' }
let server, browser, base
before(async () => {
  server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname), file = p === '/' ? path.join(root, 'templates/index.html') : path.join(root, p)
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return }
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res)
  })
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  base = `http://localhost:${server.address().port}`
  browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
})
after(async () => { await browser?.close(); server?.closeAllConnections?.(); await new Promise(r => server?.close(r)) })

// The Hospital demo: Medical sample data, extended modules
const HOSPITAL = { projectId: 'p-eko', demo: true, sampleData: 'medical', hospitalHvac: true, modules: 'extended',
  site: { name: 'Eko Hospital', finProject: 'ekoHospital', timezone: 'Asia/Dubai' }, basis: {} }

async function open(viewport, lang = 'en') {
  const ctx = await browser.newContext({ viewport }), page = await ctx.newPage()
  page.once('close', () => { ctx.close().catch(() => {}) })
  page.errors = []; page.on('pageerror', e => page.errors.push(String(e)))
  await page.addInitScript(([cfg, lg]) => { window.INJECTED_PROJECT_CONFIG = { ...cfg }; try { localStorage.setItem('eko-lang', lg) } catch (e) {} }, [HOSPITAL, lang])
  await page.goto(base + '/')
  await page.waitForFunction(() => window.EKO && window.EKO.data && document.querySelector('#ekonav .nvi'))
  return page
}
const vars = (page, names) => page.evaluate(n => { const c = document.querySelector('.dashboard-native-container'), s = getComputedStyle(c)
  return Object.fromEntries(n.map(k => [k, s.getPropertyValue(k).trim()])) }, names)
// the rail animates its width (.22 s); a headless browser can hold a transition at its start, so finish it before measuring
const setUi = async (page, on, theme) => { await page.evaluate(([v, t]) => { const c = document.querySelector('.dashboard-native-container')
  if (v) c.setAttribute('data-ui', 'v2'); else c.removeAttribute('data-ui'); if (t) c.setAttribute('data-theme', t) }, [on, theme]); await page.evaluate(() => document.getAnimations().forEach(a => { if (a instanceof CSSTransition) a.finish() })) }
const DENSITY = ['--navw', '--ovw', '--txKpiSz', '--txBodySz', '--txTitleSz']
const LAPTOP = { width: 1280, height: 665 }, LARGE = { width: 1440, height: 900 }

test('switch off: the laptop window keeps today\'s tokens, in dark and light', async () => {
  const page = await open(LAPTOP)
  try {
    // today's laptop values (the summary is already 320 at 1280 wide, base.css)
    assert.deepEqual(await vars(page, DENSITY), { '--navw': '240px', '--ovw': '320px', '--txKpiSz': '24px', '--txBodySz': '12.5px', '--txTitleSz': '14px' })
    await setUi(page, false, 'light')
    assert.equal((await vars(page, ['--s0']))['--s0'], '#E9EDF3', 'today\'s light ground')
    assert.deepEqual(page.errors, [])
  } finally { await page.close() }
})

test('switch on at the laptop size: compact density, the navigation 204 and the summary 300', async () => {
  const page = await open(LAPTOP)
  try {
    await setUi(page, true)
    assert.deepEqual(await vars(page, DENSITY), { '--navw': '204px', '--ovw': '300px', '--txKpiSz': '18px', '--txBodySz': '12.5px', '--txTitleSz': '13px' })
    assert.equal(Math.round(await page.evaluate(() => document.querySelector('#ekonav').getBoundingClientRect().width)), 204, 'the rail itself is 204 px')
    assert.deepEqual(page.errors, [])
  } finally { await page.close() }
})

test('switch on at 1440 x 900: no compact density, a large screen is unchanged', async () => {
  const page = await open(LARGE)
  try {
    await setUi(page, true)
    assert.deepEqual(await vars(page, DENSITY), { '--navw': '240px', '--ovw': '352px', '--txKpiSz': '24px', '--txBodySz': '12.5px', '--txTitleSz': '14px' })
  } finally { await page.close() }
})

test('switch on in a short wide window (1920 x 700): compact by height', async () => {
  const page = await open({ width: 1920, height: 700 })
  try {
    await setUi(page, true)
    assert.equal((await vars(page, ['--txKpiSz']))['--txKpiSz'], '18px')
  } finally { await page.close() }
})

test('switch on, phone: the stacked layout keeps its own sizes', async () => {
  const page = await open({ width: 390, height: 844 })
  try {
    await setUi(page, true)
    assert.deepEqual(await vars(page, ['--navw', '--txKpiSz']), { '--navw': '56px', '--txKpiSz': '24px' })
  } finally { await page.close() }
})

test('switch on: the D149 light ground; the viewer backdrop is unchanged', async () => {
  const page = await open(LARGE)
  try {
    await setUi(page, true, 'dark')
    assert.equal((await vars(page, ['--viewerBg']))['--viewerBg'], '#050913')
    await setUi(page, true, 'light')
    assert.deepEqual(await vars(page, ['--viewerBg', '--s0', '--s1']), { '--viewerBg': '#C9D2DE', '--s0': '#DCE2EB', '--s1': '#E9EDF3' })
  } finally { await page.close() }
})

test('card section titles: uppercase 13 px with a line above all but the first; Arabic not uppercased', async () => {
  for (const lang of ['en', 'ar']) {
    const page = await open(LARGE, lang)
    try {
      await setUi(page, true)
      // a card body with two section titles, in the asset panel the card uses
      const s = await page.evaluate(() => {
        const c = document.querySelector('.dashboard-native-container'), p = document.createElement('div')
        p.id = 'assetpanel'; p.innerHTML = '<div class="apbody"><div class="apsec">First</div><div>row</div><div class="apsec">Second</div></div>'
        c.querySelector('body, #app')?.appendChild(p) || c.appendChild(p)
        const [a, b] = p.querySelectorAll('.apsec'), cs = e => getComputedStyle(e)
        const out = { first: cs(a).borderTopWidth, second: cs(b).borderTopWidth, size: cs(b).fontSize, weight: cs(b).fontWeight, transform: cs(b).textTransform }
        p.remove(); return out
      })
      assert.deepEqual(s, { first: '0px', second: '1px', size: '13px', weight: '600', transform: lang === 'ar' ? 'none' : 'uppercase' }, lang)
    } finally { await page.close() }
  }
})
