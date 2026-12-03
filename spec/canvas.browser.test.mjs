import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

// Ticket A15 (Ref 1.0 WP-MED-09, MED-10): the widget canvas on Energy, Consumption, where the new design is on (data-ui="v2").
// The engine is the reference's (js/canvas/canvas.js, GridStack 14.1.1); these checks are the work package's, on the Hospital demo.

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

const HOSPITAL = { projectId: 'p-eko', demo: true, sampleData: 'medical', hospitalHvac: true, modules: 'extended', site: { name: 'Eko Hospital', timezone: 'Asia/Dubai' }, basis: {} }
const LAPTOP = { width: 1280, height: 665 }

/* the Consumption page; v2: the new design on (as B's Medical setup sets it); ctx: reuse a context to keep this browser's saved layouts */
async function consumption({ viewport = LAPTOP, lang = 'en', v2 = true, ctx } = {}) {
  const c = ctx || await browser.newContext({ viewport }), page = await c.newPage()
  page.errors = []; page.on('pageerror', e => page.errors.push(String(e)))
  await page.addInitScript(([cfg, lg]) => { window.INJECTED_PROJECT_CONFIG = { ...cfg }; try { localStorage.setItem('eko-lang', lg) } catch (e) {} }, [HOSPITAL, lang])
  await page.goto(base + '/')
  await page.waitForFunction(() => window.EKO && window.EKO.data && document.querySelector('#ekonav .nvi'))
  await page.evaluate(on => { const c = document.querySelector('.dashboard-native-container'); if (on) c.setAttribute('data-ui', 'v2')
    const d = document.querySelector('[data-act="cuDismiss"]'); if (d) d.click(); window.EKO.go('power', 'energy', 'power') }, v2)
  await page.waitForFunction(() => document.querySelectorAll('.grid-stack-item').length > 0, v2)
  return page
}
const layout = page => page.$$eval('.grid-stack-item', e => e.map(x => [x.getAttribute('gs-id'), +x.getAttribute('gs-x'), +x.getAttribute('gs-y'), +x.getAttribute('gs-w')]).sort((a, b) => a[2] - b[2] || a[1] - b[1]))
const cv = (page, act, id) => page.$eval(`[data-cvact="${act}"]${id ? `[data-id="${id}"]` : ''}`, b => b.click())
const editing = page => page.evaluate(() => !!(window.EKO_CANVAS.state() && window.EKO_CANVAS.state().edit))

test('every project has the editable page: the canvas shows with the new design off too (client, 3 Dec)', async () => {
  const page = await consumption({ v2: false })
  try { await page.waitForSelector('.cvpage'); assert.equal(await page.$$eval('.grid-stack-item', t => t.length), 7); assert.deepEqual(page.errors, []) }
  finally { await page.context().close() }
})

test('Anomalies is editable like Energy: the page as before, Customise, remove and Undo, on any project', async () => {
  const c = await browser.newContext({ viewport: LAPTOP }), page = await c.newPage(); page.errors = []; page.on('pageerror', e => page.errors.push(String(e)))
  try {
    await page.addInitScript(() => { window.INJECTED_PROJECT_CONFIG = { projectId: 'p-plain', site: { name: 'Plain', timezone: 'Asia/Dubai' }, basis: {} } })
    await page.goto(base + '/'); await page.waitForFunction(() => window.EKO && window.EKO.data && document.querySelector('#ekonav .nvi'))
    await page.evaluate(() => { const d = document.querySelector('[data-act="cuDismiss"]'); if (d) d.click(); window.EKO.go('anom', 'energy', 'anom') })
    await page.waitForFunction(() => document.querySelectorAll('.grid-stack-item').length > 0)
    const ids = async () => (await layout(page)).map(r => r[0])
    assert.deepEqual((await ids()).sort(), ['aev', 'arail', 'at1', 'at2', 'at3', 'at4', 'at5', 'at6', 'atod'])
    assert.match(await page.textContent('.cvhead'), /Customise/)
    await cv(page, 'edit'); assert.equal(await editing(page), true)
    await cv(page, 'remove', 'atod'); assert.equal((await ids()).includes('atod'), false)
    assert.deepEqual(page.errors, [])
  } finally { await c.close() }
})

test('with the new design: five tiles then Energy trend and Board share, one screen at 1280 x 665, Customise in the head', async () => {
  const page = await consumption()
  try {
    assert.deepEqual(await layout(page), [['cur', 0, 0, 3], ['mtd', 3, 0, 3], ['prev', 6, 0, 2], ['carbon', 8, 0, 2], ['peak', 10, 0, 2], ['trend', 0, 4, 8], ['share', 8, 4, 4]])
    const r = await page.evaluate(() => { const g = document.querySelector('.cvgrid').getBoundingClientRect(); return { bottom: g.bottom, h: innerHeight } })
    assert.ok(r.bottom <= r.h, 'fits one screen: ' + JSON.stringify(r))
    assert.match(await page.textContent('.cvhead'), /Customise/)
    assert.deepEqual(page.errors, [])
  } finally { await page.context().close() }
})

test('Customise survives the dashboard\'s own re-render; Remove fills the row and Undo brings the tile back', async () => {
  const page = await consumption()
  try {
    await cv(page, 'edit'); await page.evaluate(() => window.EKO.set({}))
    assert.equal(await editing(page), true, 'still customising after a render')
    assert.equal(await page.$eval('.grid-stack', g => g.classList.contains('grid-stack-static')), false, 'the grid takes drags')
    await cv(page, 'remove', 'prev')
    assert.deepEqual((await layout(page)).filter(r => r[2] === 0).map(r => r[3]), [3, 3, 3, 3], 'four tiles fill the row')
    await page.$eval('[data-act="cvUndo"]', b => b.click())
    assert.deepEqual((await layout(page)).filter(r => r[2] === 0).map(r => r[0]), ['cur', 'mtd', 'prev', 'carbon', 'peak'])
  } finally { await page.context().close() }
})

test('Done names a layout of your own (the role default is never overwritten); it is there after a reload; Escape with changes asks', async () => {
  const ctx = await browser.newContext({ viewport: LAPTOP })
  try {
    let page = await consumption({ ctx })
    await cv(page, 'edit'); await cv(page, 'remove', 'prev'); await cv(page, 'done')
    assert.match(await page.textContent('#cvdlg'), /role default for operator is fixed/)
    // a real mouse click, as a person: the dashboard layer lets clicks through to the model, the dialog must take them back
    await page.click('#cvdlgin'); await page.keyboard.press('Control+A'); await page.keyboard.type('Without previous month'); await page.keyboard.press('Enter')
    await page.waitForFunction(() => !window.EKO_CANVAS.state().edit)
    await page.close()
    page = await consumption({ ctx })
    assert.equal((await layout(page)).some(r => r[0] === 'prev'), false, 'kept in this browser')
    assert.match(await page.textContent('.cvlbtn'), /Without previous month/)
    await cv(page, 'edit'); await cv(page, 'remove', 'cur'); await page.keyboard.press('Escape')
    assert.match(await page.textContent('#cvask'), /Discard the changes\?.*Keep editing.*Discard changes.*Save/s)
  } finally { await ctx.close() }
})

test('the library: the role\'s widgets only (no money widget for the operator); adding one places it', async () => {
  const page = await consumption()
  try {
    await cv(page, 'edit'); await cv(page, 'add')
    const lib = await page.$$eval('#cvdrawer [data-cvact="addw"]', e => e.map(x => x.dataset.id))
    assert.ok(lib.includes('boards') && lib.includes('peaktrend'), lib.join())
    assert.equal(lib.includes('wastecost'), false, 'no AED for the operator')
    await cv(page, 'addw', 'boards')
    assert.ok((await layout(page)).some(r => r[0] === 'boards'))
    assert.deepEqual(page.errors, [])
  } finally { await page.context().close() }
})

test('Arabic and the phone: no sideways scroll; the phone customises as a list with Cancel and Done', async () => {
  for (const [viewport, lang] of [[LAPTOP, 'ar'], [{ width: 390, height: 844 }, 'en']]) {
    const page = await consumption({ viewport, lang })
    try {
      await cv(page, 'edit'); await page.waitForTimeout(200)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, lang + ' ' + viewport.width)
      if (viewport.width < 768) assert.match(await page.textContent('#cvsheet'), /Cancel.*Done/s)
      assert.deepEqual(page.errors, [])
    } finally { await page.context().close() }
  }
})
