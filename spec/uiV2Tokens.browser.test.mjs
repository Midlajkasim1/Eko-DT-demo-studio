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
  // the page loads js/ui/*.js itself (templates/index.html, B's wiring); loading one again would add its click listeners twice
  const add = page.addScriptTag.bind(page)
  page.addScriptTag = async o => (o.url && await page.evaluate(u => !!document.querySelector(`script[src="${u}"]`), o.url)) ? null : add(o)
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

// Ticket A02 (WP-BASE-01A, 01B): the alert standard's hues and the shared patterns
const PATTERNS = `<div class="ekAlBox" data-sev="high" style="height:50px">box</div>
  <div class="ekAlBox" data-sev="high" data-ack="1">acked</div>
  <div class="ekAlRow" data-sev="critical" data-child="1">child row</div>
  <div class="ekBanner" data-sev="medium">one priority</div>
  <div class="ekBanner" data-sev="critical" data-mixed="1">mixed</div>
  <span class="ekPri" data-sev="high">P2 High</span><span class="ekTrip">Tripped</span>
  <div class="ekTile" data-sev="critical">a KPI tile</div>`
const patterns = page => page.evaluate(html => {
  const c = document.querySelector('.dashboard-native-container'), host = document.createElement('div')
  host.style.cssText = 'position:fixed; top:80px; left:300px; width:340px; z-index:99999'; host.innerHTML = html; (c.querySelector('body') || c).appendChild(host)
  const [box, acked, row, b1, bMix, pri, trip, tile] = host.children, cs = (e, p) => getComputedStyle(e, p)
  const bar = cs(box, '::before'), r = box.getBoundingClientRect()
  const out = { barColor: bar.backgroundColor, barW: bar.width, barH: Math.round(parseFloat(bar.height) / box.clientHeight * 100), barStart: bar.insetInlineStart,
    boxTinted: cs(box).backgroundColor !== cs(acked).backgroundColor, rowBarStart: cs(row, '::before').insetInlineStart,
    banner1Bg: cs(b1).backgroundColor, bannerMixBg: cs(bMix).backgroundColor, bannerMixBar: cs(bMix, '::before').backgroundColor,
    chipBg: cs(pri).backgroundColor, chipIcon: cs(pri, '::before').backgroundImage.startsWith('url("data:image/svg+xml'),
    tripBg: cs(trip).backgroundColor, tileBorder: cs(tile).borderTopColor, tileBar: cs(tile, '::before').content }
  host.remove(); return out }, PATTERNS)

test('A02 switch off: today\'s severity hues stay', async () => {
  const page = await open(LARGE)
  try { await setUi(page, false, 'dark'); assert.deepEqual(await vars(page, ['--sevCrit', '--sevHigh', '--sevMed']), { '--sevCrit': '#F4685E', '--sevHigh': '#F08A3C', '--sevMed': '#C4B03A' }) }
  finally { await page.close() }
})

test('A02 switch on: one hue per priority in both themes, text in the Txt tokens', async () => {
  const page = await open(LARGE)
  try {
    for (const [theme, txt] of [['dark', '#FFA654'], ['light', '#B9500B']]) {
      await setUi(page, true, theme)
      assert.deepEqual(await vars(page, ['--sevCrit', '--sevHigh', '--sevMed', '--sevTrip', '--sevHighTxt']),
        { '--sevCrit': '#EF3348', '--sevHigh': '#F97316', '--sevMed': '#F5B800', '--sevTrip': '#E5243B', '--sevHighTxt': txt }, theme)
    }
  } finally { await page.close() }
})

test('A02 patterns: bar 3 px at 60 % on the start edge, tinted vs mixed banner, neutral chips and tiles, solid Tripped', async () => {
  const page = await open(LARGE)
  try {
    await setUi(page, true, 'dark')
    const p = await patterns(page)
    assert.equal(p.barColor, 'rgb(249, 115, 22)'); assert.equal(p.barW, '3px'); assert.equal(p.barH, 60); assert.equal(p.barStart, '0px')
    assert.ok(p.boxTinted, 'the alarm box is tinted until acknowledged')
    assert.equal(p.rowBarStart, '14px', 'a child row indents its bar')
    assert.equal(p.banner1Bg, 'rgba(255, 214, 51, 0.14)', 'one priority: tinted')
    assert.equal(p.bannerMixBar, 'rgb(239, 51, 72)'); assert.notEqual(p.bannerMixBg, 'rgba(255, 77, 94, 0.16)', 'mixed: no tint')
    assert.ok(p.chipIcon, 'the chip carries the priority icon'); assert.notEqual(p.chipBg, 'rgb(249, 115, 22)', 'the chip itself is neutral')
    assert.equal(p.tripBg, 'rgb(229, 36, 59)')
    assert.notEqual(p.tileBorder, 'rgb(239, 51, 72)'); assert.equal(p.tileBar, 'none', 'a KPI tile has no priority bar')
    assert.deepEqual(page.errors, [])
  } finally { await page.close() }
})

test('A02 Arabic: the bar sits on the start edge, which is the right', async () => {
  const page = await open(LARGE, 'ar')
  try {
    await setUi(page, true, 'dark')
    const side = await page.evaluate(() => { const c = document.querySelector('.dashboard-native-container'), b = document.createElement('div')
      b.className = 'ekAlBox'; b.dataset.sev = 'high'; b.style.cssText = 'position:fixed; top:80px; left:300px; width:300px; height:40px'; (c.querySelector('body') || c).appendChild(b)
      const s = getComputedStyle(b, '::before'); const out = { left: s.left, right: s.right }; b.remove(); return out })
    assert.equal(side.right, '0px', 'the bar is on the right in Arabic')
  } finally { await page.close() }
})

// Ticket A03 (WP-BASE-02C): the right panel frame's widths, Wide (never saved), Wide belonging to the card, the free model area
const settle = async page => { await page.waitForTimeout(450); await page.evaluate(() => document.getAnimations().forEach(a => { if (a instanceof CSSTransition) a.finish() })) }
const panelW = page => page.evaluate(() => { const a = document.getElementById('assetpanel'), m = document.getElementById('modpanel')
  const el = a && a.getBoundingClientRect().width > 0 ? a : m; return el ? Math.round(el.getBoundingClientRect().width) : null })
const wideBtn = page => page.evaluate(() => { const b = document.querySelector('.spwide'); return b ? { pressed: b.getAttribute('aria-pressed'), next: b.nextElementSibling && b.nextElementSibling.className } : null })
// the Brief opens over the panel on arrival (as it should): collapse it, as a user would, before using the panel's header
async function onV2(page) { await setUi(page, true); const b = page.locator('[data-act="cuDismiss"]'); if (await b.count()) await b.first().click().catch(() => {}); await settle(page) }
// a render can take the focus between presses: focus the handle before each one
const keysOnHandle = async (page, key, n = 1) => { for (let i = 0; i < n; i++) { await page.focus('.sphandle[data-split="panel"]'); await page.keyboard.press(key); await page.waitForTimeout(60) } await settle(page) }

test('A03 switch off: no Wide button, the panel keeps today\'s width', async () => {
  const page = await open(LARGE)
  try { await settle(page); const w0 = await panelW(page); assert.equal(await wideBtn(page), null); assert.ok(w0 > 0); }
  finally { await page.close() }
})

test('A03 switch on: Standard 380 at 1440, Wide 65 % of the stage, Wide is never saved', async () => {
  const page = await open(LARGE)
  try {
    await onV2(page)
    assert.equal(await panelW(page), 380)
    assert.match((await wideBtn(page)).next, /ovcollapse/, 'the Wide button sits just before the collapse control')
    await page.click('.spwide'); await settle(page)
    assert.equal(await panelW(page), Math.round((1440 - 240) * 0.65)); assert.equal((await wideBtn(page)).pressed, 'true')
    await page.reload(); await page.waitForFunction(() => document.querySelector('#ekonav .nvi')); await onV2(page)
    assert.equal(await panelW(page), 380, 'a reload opens at Standard, never Wide')
    assert.deepEqual(page.errors, [])
  } finally { await page.close() }
})

test('A03 switch on at the laptop size: the panel opens at 340', async () => {
  const page = await open(LAPTOP)
  try { await onV2(page); assert.equal(await panelW(page), 340) } finally { await page.close() }
})

test('A03: a dragged (keyboard) width is remembered, capped at the default plus 40 %', async () => {
  const page = await open(LARGE)
  try {
    await onV2(page)
    await keysOnHandle(page, 'ArrowLeft', 4); assert.equal(await panelW(page), 444)
    await page.reload(); await page.waitForFunction(() => document.querySelector('#ekonav .nvi')); await onV2(page)
    assert.equal(await panelW(page), 444, 'remembered')
    await keysOnHandle(page, 'End'); assert.equal(await panelW(page), 780, 'End: the end of the range in this tab')
    await page.reload(); await page.waitForFunction(() => document.querySelector('#ekonav .nvi')); await onV2(page)
    assert.equal(await panelW(page), 532, 'remembered at most 380 + 40 %')
  } finally { await page.close() }
})

test('A03: Wide belongs to the card; closing the Wide card brings the width back, a width dragged on the card stays', async () => {
  const page = await open(LARGE)
  try {
    await onV2(page)
    const id = await page.evaluate(() => (window.EKO.data.assets || [])[0].id)
    await page.evaluate(i => window.EKO.set({ assetSel: i }), id); await settle(page)
    assert.match((await wideBtn(page)).next || '', /iconbtn/, 'the card has its Wide button before its close button')
    await page.click('.spwide'); await settle(page); assert.equal(await panelW(page), 780)
    await page.evaluate(() => window.EKO.set({ assetSel: null })); await settle(page)
    assert.equal(await panelW(page), 380, 'back to the width before the card')
    await page.evaluate(i => window.EKO.set({ assetSel: i }), id); await settle(page)
    await keysOnHandle(page, 'ArrowLeft', 2)
    await page.evaluate(() => window.EKO.set({ assetSel: null })); await settle(page)
    assert.equal(await panelW(page), 412, 'the operator\'s width stays')
    assert.deepEqual(page.errors, [])
  } finally { await page.close() }
})

test('A03: the free model area ends where the right panel starts', async () => {
  const page = await open(LARGE)
  try {
    await onV2(page)
    const r = await page.evaluate(() => { const f = window.EKO_SPLIT.freeArea(), p = document.getElementById('modpanel').getBoundingClientRect(); return f && { right: Math.round(f.right), panel: Math.round(p.left), w: Math.round(f.width) } })
    assert.ok(r, 'a free area is reported'); assert.equal(r.right, r.panel); assert.ok(r.w > 300)
  } finally { await page.close() }
})

// Ticket A04 (WP-BASE-02E): right to left in Arabic, and tags that read left to right inside it
test('A04 Arabic: the menu on the right, the side panel on the left', async () => {
  const page = await open(LARGE, 'ar')
  try {
    await setUi(page, true)
    const r = await page.evaluate(() => {
      const box = s => { const e = document.querySelector(s), b = e && e.getBoundingClientRect(); return b && b.width > 0 ? { l: b.left, r: b.right } : null }
      return { w: innerWidth, dir: document.querySelector('.dashboard-native-container').dir, nav: box('#ekonav'), panel: box('#modpanel') }
    })
    assert.equal(r.dir, 'rtl')
    assert.ok(r.nav && r.nav.l > r.w / 2, 'the menu sits on the right: ' + JSON.stringify(r.nav))
    if (r.panel) assert.ok(r.panel.r < r.w / 2, 'the side panel sits on the left: ' + JSON.stringify(r.panel))
  } finally { await page.close() }
})

test('A04 tags: "FCU L2-01" in Arabic text reads left to right, in the code font, and never breaks', async () => {
  const page = await open(LARGE, 'ar')
  try {
    await setUi(page, true)
    const t = await page.evaluate(() => {
      const c = document.querySelector('.dashboard-native-container'), p = document.createElement('p')
      p.style.cssText = 'width:40px; font-size:13px; line-height:16px'
      p.innerHTML = 'الوحدة <span class="ekTag">FCU L2-01</span> تعمل'
      ;(c.querySelector('#app') || c).appendChild(p)
      const s = p.querySelector('.ekTag'), cs = getComputedStyle(s), rects = s.getClientRects().length
      const out = { direction: cs.direction, bidi: cs.unicodeBidi, wrap: cs.whiteSpace, font: cs.fontFamily.split(',')[0].replace(/["']/g, ''), lines: rects }
      p.remove(); return out
    })
    assert.deepEqual(t, { direction: 'ltr', bidi: 'isolate', wrap: 'nowrap', font: 'JetBrains Mono', lines: 1 })
  } finally { await page.close() }
})

// Ticket A05 (WP-CORE-01A, CORE-01B, CORE-03): the priority chip and marker agree; the "Show in model" chip and panel eye button are one state
const ALARM = { id: 'fin-1', asset: 'FCU L2-01', sev: 'high', ack: null, raisedAt: Date.now() - 7200000, wo: { id: 'WO-5127', status: 'Assigned' } }
async function a05(page) {
  await page.addScriptTag({ url: '/static/dashboard/js/ui/alarm-ui.js' })
  await setUi(page, true)
  return page.evaluate(al => {
    const U = window.EKO_ALUI, c = document.querySelector('.dashboard-native-container'), lang = c.getAttribute('lang') === 'ar' ? 'ar' : 'en'
    const d = document.createElement('div'); d.id = 'a05'
    d.innerHTML = `<div id="row">${U.markersChip(lang)} <span id="next">x</span></div>${U.markersButton(lang)}<p>${U.chip(al, lang)}</p>${U.markerHtml(al.asset, [al], { lang })}`
    ;(c.querySelector('#app') || c).appendChild(d)
    window.__ev = []; window.addEventListener('eko-ui', e => window.__ev.push(e.detail))
  }, ALARM)
}
const a05State = page => page.evaluate(() => {
  const q = s => document.querySelector('#a05 ' + s), b = e => getComputedStyle(e, '::before')
  return { chip: q('.ekMkChip').getAttribute('aria-pressed'), btn: q('.ekMkBtn').getAttribute('aria-pressed'), tip: q('.ekMkChip').title,
    markers: document.querySelector('.dashboard-native-container').getAttribute('data-markers'), marker: getComputedStyle(q('.ekMarker')).visibility,
    nextX: Math.round(q('#next').getBoundingClientRect().left), events: window.__ev.map(e => e.action + ':' + e.on),
    chipIcon: b(q('.ekPri')).backgroundImage, markerIcon: b(q('.ekMarker')).backgroundImage }
})

test('A05: the chip and the marker of one alarm show the same priority icon', async () => {
  const page = await open(LARGE)
  try {
    await page.evaluate(() => { try { localStorage.removeItem('eko-markers') } catch (e) {} })
    await a05(page)
    const s = await a05State(page)
    assert.ok(s.chipIcon.includes('F97316') && s.chipIcon === s.markerIcon, 'the High triangle on both')
    assert.equal(await page.textContent('#a05 .ekPri'), 'P2 · High')
  } finally { await page.close() }
})

test('A05: the chip and the panel eye button are one state; off hides the markers only, moves nothing, and survives a reload', async () => {
  const page = await open(LARGE)
  try {
    await page.evaluate(() => { try { localStorage.removeItem('eko-markers') } catch (e) {} })
    await a05(page)
    const on = await a05State(page)
    assert.deepEqual([on.chip, on.btn, on.marker, on.tip], ['true', 'true', 'visible', 'Show in model'], 'default: markers shown')
    await page.$eval('#a05 .ekMkChip', b => b.click())
    const off = await a05State(page)
    assert.deepEqual([off.chip, off.btn, off.markers, off.marker, off.tip], ['false', 'false', 'off', 'hidden', 'Markers hidden on the model'])
    assert.equal(off.nextX, on.nextX, 'nothing in the row moves')
    assert.deepEqual(off.events, ['markers.toggle:false'], 'one action for the shared state')
    await page.$eval('#a05 .ekMkBtn', b => b.click())
    const back = await a05State(page)
    assert.deepEqual([back.chip, back.btn, back.marker], ['true', 'true', 'visible'], 'the panel button switches the chip too')
    await page.$eval('#a05 .ekMkBtn', b => b.click())
    await page.reload(); await page.waitForFunction(() => document.querySelector('#ekonav .nvi'))
    await a05(page)
    assert.equal((await a05State(page)).chip, 'false', 'the off state is kept after a reload')
    await page.evaluate(() => { try { localStorage.removeItem('eko-markers') } catch (e) {} })
  } finally { await page.close() }
})

test('A05: Arabic words on the chip; a 44 px marker on touch', async () => {
  const page = await open(LARGE, 'ar')
  try {
    await page.evaluate(() => { try { localStorage.removeItem('eko-markers') } catch (e) {} })
    await a05(page)
    assert.equal((await page.textContent('#a05 .ekMkChip')).trim(), 'إظهار في النموذج')
    assert.equal(await page.textContent('#a05 .ekPri'), 'P2 · مرتفع')
  } finally { await page.close() }
  const ctx = await browser.newContext({ viewport: LARGE, hasTouch: true, isMobile: true }), touch = await ctx.newPage()
  try {
    await touch.addInitScript(cfg => { window.INJECTED_PROJECT_CONFIG = { ...cfg } }, HOSPITAL)
    await touch.goto(base + '/'); await touch.waitForFunction(() => window.EKO && window.EKO.data)
    await a05(touch)
    const box = await touch.evaluate(() => { const r = document.querySelector('#a05 .ekMarker').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)] })
    assert.deepEqual(box, [44, 44])
  } finally { await ctx.close() }
})

// Ticket A06 (WP-CORE-06A, CORE-06B): the equipment card frame
const O2 = { id: 'O2-LINE-1', tag: 'O2-LINE-1', nameEn: 'Oxygen line, Level 1, operating theatre supply manifold', level: 'Level 1 · OXYGEN STORE 78', typeEn: 'Medical gas line', wtyEnd: '2026-12-31', cafm: null }
const O2AL = { id: 'fin-o2', asset: 'O2-LINE-1', sev: 'critical', ack: null, raisedAt: Date.now() - 3600000 }
async function a06(page, width = 340) {
  await page.addScriptTag({ url: '/static/dashboard/js/ui/alarm-ui.js' }); await page.addScriptTag({ url: '/static/dashboard/js/ui/card-ui.js' })
  await setUi(page, true)
  await page.evaluate(([a, al, wd]) => {
    const c = document.querySelector('.dashboard-native-container'), d = document.createElement('div')
    d.id = 'a06'; d.style.cssText = `position:fixed; top:0; inset-inline-end:0; width:${wd}px; z-index:99999; background:var(--s2)`
    d.innerHTML = window.EKO_CARDUI.frame({ asset: a, alarms: [al], can: { shelve: true }, site: { sourceWord: 'FIN' } })
    ;(c.querySelector('body') || c).appendChild(d)
    window.__ev = []; window.addEventListener('eko-ui', e => window.__ev.push(e.detail))
  }, [O2, O2AL, width])
}
const press = (page, sel) => page.$eval('#a06 ' + sel, b => b.click())
const events = page => page.evaluate(() => window.__ev)

test('A06: at 340 px the long name wraps, never cut, and the buttons stay on line 1', async () => {
  const page = await open(LARGE)
  try {
    await a06(page)
    const r = await page.evaluate(() => {
      const n = document.querySelector('#a06 .ekCardName'), b = document.querySelector('#a06 .ekCardBtns'), cs = getComputedStyle(n)
      return { cut: n.scrollWidth > n.clientWidth + 1, ellipsis: cs.textOverflow, lines: Math.round(n.getBoundingClientRect().height / parseFloat(cs.lineHeight)),
        sameLine: Math.abs(b.getBoundingClientRect().top - n.getBoundingClientRect().top) < 6 }
    })
    assert.deepEqual(r.cut, false); assert.notEqual(r.ellipsis, 'ellipsis'); assert.ok(r.lines >= 2, 'wraps: ' + r.lines); assert.ok(r.sameLine, 'buttons on line 1')
  } finally { await page.close() }
})

test('A06: Acknowledge in EKO is pressed twice; Shelve offers 1, 4 or 8 h; tabs and the warranty line send their actions', async () => {
  const page = await open(LARGE)
  try {
    await a06(page)
    await press(page, '.ekCardMain')
    assert.match(await page.textContent('#a06 .ekCardMain'), /^Acknowledge Oxygen line, .* in EKO\? Press again$/)
    assert.equal(await page.$eval('#a06 .ekCardMain', e => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > e.closest('#a06').getBoundingClientRect().right + 1), false, 'the armed text with a long name wraps, never cut')
    assert.deepEqual(await events(page), [], 'the first press only asks')
    await press(page, '.ekCardMain')
    assert.deepEqual((await events(page)).map(e => [e.action, e.alarmId, e.assetId]), [['alarm.ack', 'fin-o2', 'O2-LINE-1']])
    await press(page, '[data-ekact="shelve.menu"]')
    assert.equal(await page.$eval('#a06 .ekCardFoot .ekMenu', m => m.hidden), false, 'the Shelve menu opens')
    const t0 = Date.now(); await press(page, '[data-ekact="alarm.shelve"][data-v="4"]')
    const sh = (await events(page)).at(-1)
    assert.equal(sh.action, 'alarm.shelve'); assert.ok(Math.abs(sh.until - (t0 + 4 * 3600000)) < 60000, 'until 4 h ahead')
    assert.equal(await page.$eval('#a06 .ekCardFoot .ekMenu', m => m.hidden), true, 'the menu closes on a choice')
    await press(page, '[role="tab"][data-v="activity"]'); await press(page, '.ekWty')
    assert.deepEqual((await events(page)).slice(-2).map(e => e.action + ':' + e.value), ['card.tab:activity', 'card.tab:docs'])
    assert.equal(await page.$eval('#a06 [data-ekact="cafm.open"]', b => b.disabled), true, 'no CAFM record: disabled, never hidden')
  } finally { await page.close() }
})

test('A06 phone: the main button is full width', async () => {
  const page = await open({ width: 390, height: 844 })
  try {
    await a06(page, 390)
    const r = await page.evaluate(() => ({ btn: document.querySelector('#a06 .ekCardMain').getBoundingClientRect().width, foot: document.querySelector('#a06 .ekCardFoot').getBoundingClientRect().width }))
    assert.ok(r.btn > r.foot * 0.5, 'wide on the phone: ' + JSON.stringify(r))
  } finally { await page.close() }
})

test('A06: the five tabs (with Control) fit in one row at 340 px, in English and Arabic', async () => {
  for (const lang of ['en', 'ar']) {
    const page = await open(LARGE, lang)
    try {
      await page.addScriptTag({ url: '/static/dashboard/js/ui/alarm-ui.js' }); await page.addScriptTag({ url: '/static/dashboard/js/ui/card-ui.js' })
      await setUi(page, true)
      const r = await page.evaluate(([a, al, lg]) => {
        const c = document.querySelector('.dashboard-native-container'), d = document.createElement('div')
        d.style.cssText = 'position:fixed; top:0; left:0; width:340px; z-index:99999'
        d.innerHTML = window.EKO_CARDUI.frame({ asset: a, alarms: [al], lang: lg, can: { control: true } }); c.querySelector('body').appendChild(d)
        const t = d.querySelector('.ekCardTabs'); return { n: t.querySelectorAll('[role="tab"]').length, over: t.scrollWidth - t.clientWidth }
      }, [O2, O2AL, lang])
      assert.equal(r.n, 5); assert.ok(r.over <= 0, `${lang}: the tab row overflows by ${r.over} px`)
    } finally { await page.close() }
  }
})

// Ticket A07 (WP-CORE-02A, 02B, 05): the marker popup controller and the Overview panel rows
async function a07(page) {
  for (const f of ['alarm-ui.js', 'popup-ui.js', 'overview-ui.js']) await page.addScriptTag({ url: '/static/dashboard/js/ui/' + f })
  await onV2(page)   // the Brief opens on arrival over the model: collapse it, as a user would
  await page.evaluate(() => { window.__ev = []; window.addEventListener('eko-ui', e => window.__ev.push(e.detail)) })
}
const popOpen = (page, id, x, y, area) => page.evaluate(([id, x, y, area]) => {
  const a = { id, tag: id, nameEn: 'Unit ' + id }, al = { id: 'al-' + id, asset: id, sev: 'high', raisedAt: Date.now() - 3600000 }
  return !!window.EKO_POPUI.open({ assetId: id, anchor: { x, y }, area, html: window.EKO_POPUI.html({ asset: a, alarm: al }) })
}, [id, x, y, area])
const popState = page => page.evaluate(() => {
  const p = document.querySelector('.ekPop'), l = document.querySelector('.ekLead')
  if (!p) return null
  const r = p.getBoundingClientRect(), d = l.querySelector('path').getAttribute('d') || ''
  return { n: document.querySelectorAll('.ekPop').length, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), bottom: Math.round(innerHeight - r.bottom),
    line: getComputedStyle(l).display !== 'none' && !!d, from: d.split(' Q')[0], focus: document.activeElement && document.activeElement.hasAttribute('data-ekpop-close') }
})
const AREA = { left: 300, top: 60, right: 1100, bottom: 860 }

test('A07 popup: one at a time beside its marker with a line; the same marker, Esc or the close button close it', async () => {
  const page = await open(LARGE)
  try {
    await a07(page)
    await popOpen(page, 'A', 500, 400, AREA)
    let s = await popState(page)
    assert.equal(s.n, 1); assert.ok(s.x > 500, 'to the end side of the marker'); assert.ok(s.line && s.from === 'M500 400', 'the line starts at the marker'); assert.ok(s.focus, 'focus on close')
    await popOpen(page, 'B', 600, 500, AREA)
    s = await popState(page); assert.equal(s.n, 1, 'another marker: still one popup'); assert.equal(s.from, 'M600 500')
    assert.equal(await popOpen(page, 'B', 600, 500, AREA), false); assert.equal(await popState(page), null, 'the same marker closes it')
    await popOpen(page, 'C', 500, 400, AREA); await page.keyboard.press('Escape'); assert.equal(await popState(page), null, 'Esc closes')
    await popOpen(page, 'D', 500, 400, AREA); await page.$eval('.ekPop [data-ekpop-close]', b => b.click()); assert.equal(await popState(page), null, 'the close button closes')
  } finally { await page.close() }
})

test('A07 popup: drag by the top row (the line follows); the camera moving hides the line, which returns after it stops; out of view closes', async () => {
  const page = await open(LARGE)
  try {
    await a07(page)
    await popOpen(page, 'A', 400, 700, AREA)   // below the collapsed Brief, which stays above the model's popup
    const s0 = await popState(page)
    const top = await page.$eval('.ekPop .ekPopTop', e => { const r = e.getBoundingClientRect(); return { x: r.left + 40, y: r.top + r.height / 2 } })
    await page.mouse.move(top.x, top.y); await page.mouse.down(); await page.mouse.move(top.x + 200, top.y + 60, { steps: 6 }); await page.mouse.up()
    const s1 = await popState(page)
    assert.deepEqual([s1.x - s0.x, s1.y - s0.y], [200, 60], 'dragged 200 px across and 60 down'); assert.ok(s1.line && s1.from === 'M400 700', 'the line still from the marker')
    await page.evaluate(() => window.EKO_POPUI.cameraMoving(true))
    assert.equal((await popState(page)).line, false, 'hidden while the camera moves')
    await page.evaluate(() => { window.EKO_POPUI.moveAnchor({ x: 350, y: 680 }); window.EKO_POPUI.cameraMoving(false) })
    await page.waitForTimeout(400)
    const s2 = await popState(page)
    assert.ok(s2.line && s2.from === 'M350 680', 'redrawn from the new place'); assert.deepEqual([s2.x - s1.x, s2.y - s1.y], [-50, -20], 'the dragged offset kept')
    await page.evaluate(() => window.EKO_POPUI.moveAnchor(null))
    assert.equal(await popState(page), null, 'the marker left the view: closed')
    assert.ok((await page.evaluate(() => window.__ev.map(e => e.action))).includes('popup.close'))
  } finally { await page.close() }
})

test('A07 popup: Details sends card.open; Arabic opens on the left; the phone gets a bottom sheet with no line', async () => {
  const page = await open(LARGE, 'ar')
  try {
    await a07(page)
    await popOpen(page, 'A', 700, 400, AREA)
    const s = await popState(page); assert.ok(s.x + s.w < 700, 'Arabic: the end side is the left')
    await page.$eval('.ekPop [data-ekact="card.open"]', b => b.click())
    assert.deepEqual((await page.evaluate(() => window.__ev)).map(e => e.action + ':' + e.assetId), ['card.open:A'])
  } finally { await page.close() }
  const ph = await open({ width: 390, height: 844 })
  try {
    await a07(ph)
    await popOpen(ph, 'A', 200, 300, { left: 0, top: 0, right: 390, bottom: 844 })
    const s = await popState(ph); assert.deepEqual([s.x, s.bottom, s.w, s.line], [0, 0, 390, false])
  } finally { await ph.close() }
})

test('A07 Overview: rows open the card; the panel eye is the same state as the dropdown chip', async () => {
  const page = await open(LARGE)
  try {
    await a07(page)
    try { await page.evaluate(() => localStorage.removeItem('eko-markers')) } catch (e) {}
    await page.evaluate(() => {
      const c = document.querySelector('.dashboard-native-container'), d = document.createElement('div'), now = Date.now()
      d.id = 'a07'; d.style.cssText = 'position:fixed; top:0; right:0; width:340px; z-index:99999; background:var(--s2)'
      d.innerHTML = '<div>' + window.EKO_OVUI.headerTools('en') + window.EKO_ALUI.markersChip('en') + '</div>' +
        window.EKO_OVUI.notNormal({ alarms: [{ id: '1', asset: 'FCU L2-01', sev: 'high', raisedAt: now - 3600000 }], assets: { 'FCU L2-01': { id: 'FCU L2-01', tag: 'FCU L2-01' } } })
      c.querySelector('body').appendChild(d)
    })
    await page.$eval('#a07 .ekNNRow', b => b.click())
    await page.$eval('#a07 .ekMkBtn', b => b.click())
    const r = await page.evaluate(() => ({ ev: window.__ev.map(e => e.action + ':' + (e.assetId == null ? e.on : e.assetId)), chip: document.querySelector('#a07 .ekMkChip').getAttribute('aria-pressed') }))
    assert.deepEqual(r.ev, ['card.open:FCU L2-01', 'markers.toggle:false']); assert.equal(r.chip, 'false', 'the panel eye switched the chip too')
    await page.evaluate(() => localStorage.removeItem('eko-markers'))
  } finally { await page.close() }
})

// Ticket A08 (WP-CORE-06C, 06D): the Alarm, Activity and Documents tabs inside the A06 card
const DOCS = { asset: { tag: 'O2-LINE-1', make: 'BeaconMedaes', serves: ['Theatre 1', 'Theatre 2'], servesAssumed: true },
  docs: { om: { name: 'Manifold O&M', date: '2024-02-01', url: '/om.pdf' }, data: { name: 'Datasheet', demo: true } }, warranty: { provider: 'BeaconMedaes', end: '2026-12-31' } }
async function a08(page, width, tab, lang = 'en', phone = false) {
  for (const f of ['alarm-ui.js', 'card-ui.js', 'tabs-ui.js']) await page.addScriptTag({ url: '/static/dashboard/js/ui/' + f })
  await setUi(page, true)
  await page.evaluate(([a, al, wd, tb, lg, ph, docs]) => {
    const T = window.EKO_TABSUI, c = document.querySelector('.dashboard-native-container'), d = document.createElement('div')
    const body = tb === 'docs' ? T.docsTab({ ...docs, lang: lg, phone: ph })
      : tb === 'activity' ? T.activityTab({ lang: lg, phone: ph, open: [{ id: 'WO-5127', type: 'cm', state: 'Assigned', raised: '2026-11-05' }], spares: [{ part: 'Regulator', qty: 1 }], events: [{ at: '08:00', alarm: al }] })
      : T.alarmTab({ lang: lg, alarms: [al], guide: { steps: ['Check the manifold'], causes: [{ text: 'Cylinder empty', verdict: 'ruledOut', value: '180 bar' }] }, readings: [{ label: 'Line pressure', value: 3.1, unit: 'bar' }] })
    d.id = 'a08'; d.style.cssText = `position:fixed; top:0; inset-inline-end:0; width:${wd}px; height:100vh; overflow:auto; z-index:99999; background:var(--s2)`
    d.innerHTML = window.EKO_CARDUI.frame({ asset: a, alarms: [al], lang: lg, tab: tb, body })
    ;(c.querySelector('body') || c).appendChild(d)
    window.__ev = []; window.addEventListener('eko-ui', e => window.__ev.push(e.detail))
  }, [O2, O2AL, width, tab, lang, phone, DOCS])
}
const cols = page => page.$eval('#a08 .ekTab', t => getComputedStyle(t).gridTemplateColumns.split(' ').length)

test('A08: one column at 340 px, two once the card is Wide (640 px or more), for all three tabs', async () => {
  const page = await open(LARGE)
  try {
    for (const tab of ['alarm', 'activity', 'docs']) {
      await a08(page, 340, tab); assert.equal(await cols(page), 1, tab + ' at 340')
      const over = await page.$eval('#a08', d => d.scrollWidth - d.clientWidth); assert.ok(over <= 0, `${tab}: overflows by ${over} px`)
      await page.$eval('#a08', d => { d.style.width = '700px' }); assert.equal(await cols(page), 2, tab + ' at 700')
      await page.$eval('#a08', d => d.remove())
    }
    assert.deepEqual(page.errors, [])
  } finally { await page.close() }
})

test('A08 Documents: Open sends doc.open; a demo placeholder sends nothing; Arabic fits at 340 px', async () => {
  const page = await open(LARGE)
  try {
    await a08(page, 340, 'docs')
    await page.$eval('#a08 .ekOpen:not([disabled])', b => b.click()); await page.$eval('#a08 .ekOpen[data-demo]', b => b.click())
    assert.deepEqual((await page.evaluate(() => window.__ev)).map(e => e.action + ':' + e.value), ['doc.open:/om.pdf'])
  } finally { await page.close() }
  const ar = await open(LARGE, 'ar')
  try {
    await a08(ar, 340, 'docs', 'ar')
    assert.ok(await ar.$eval('#a08', d => d.scrollWidth - d.clientWidth) <= 0)
  } finally { await ar.close() }
})

test('A08 phone: Spares and Event log fold closed with 44 px titles; Documents shows "Show missing"', async () => {
  const page = await open({ width: 390, height: 844 })
  try {
    await a08(page, 390, 'activity', 'en', true)
    const f = await page.$$eval('#a08 details.ekFold', ds => ds.map(d => ({ open: d.open, h: d.querySelector('summary').getBoundingClientRect().height })))
    assert.equal(f.length, 2); assert.ok(f.every(x => !x.open && x.h >= 44), JSON.stringify(f))
    await page.$eval('#a08', d => d.remove()); await a08(page, 390, 'docs', 'en', true)
    assert.match(await page.textContent('#a08'), /Show missing \(\d\)/)
  } finally { await page.close() }
})

// Ticket A16 (reference L2): the Layers panel from B's layersPanel(E) props
const LAYP = { groups: [['arch', 'layArch', true], ['str', 'layStr', true], ['mech', 'layMech', false], ['elec', 'layElec', false], ['plumb', 'layPlumb', true], ['equip', 'layEquip', true]]
  .map(([id, labelKey, visible]) => ({ id, labelKey, visible })), presets: [{ id: 'pipes only', name: 'Pipes only', selection: { mode: 'custom', visibleGroupIds: ['plumb'] } }], selection: { mode: 'default' }, selectedPresetId: null }
async function a16(page, lang = 'en', width = 296) {
  await page.addScriptTag({ url: '/static/dashboard/js/ui/layers-ui.js' })
  await setUi(page, true)
  await page.evaluate(([p, lg, wd]) => {
    const c = document.querySelector('.dashboard-native-container'), d = document.createElement('div')
    d.id = 'a16'; d.style.cssText = `position:fixed; top:40px; inset-inline-end:40px; width:${wd}px; padding:12px; z-index:99999; background:var(--s2); box-sizing:border-box`
    d.innerHTML = window.EKO_LAYUI.html({ ...p, lang: lg, t: k => window.EKO.t(k) })
    ;(c.querySelector('body') || c).appendChild(d)
    window.__ev = []; window.addEventListener('eko-ui', e => window.__ev.push(e.detail))
  }, [LAYP, lang, width])
}

test('A16 Layers: a switch sends its layer and the new state; the search narrows the rows and says when nothing matches', async () => {
  const page = await open(LARGE)
  try {
    await a16(page)
    assert.equal(await page.$eval('#a16 [data-v="arch"] .ekLayN', e => e.textContent), 'Architecture', 'the dashboard\'s own word')
    await page.$eval('#a16 [data-v="mech"]', b => b.click()); await page.$eval('#a16 [data-v="arch"]', b => b.click())
    assert.deepEqual(await page.evaluate(() => window.__ev), [{ action: 'layer.set', groupId: 'mech', visible: true }, { action: 'layer.set', groupId: 'arch', visible: false }])
    await page.fill('#a16 .ekLayQ', 'duct')
    assert.deepEqual(await page.$$eval('#a16 .ekLayRow', r => r.filter(x => !x.hidden && x.offsetHeight).map(x => x.dataset.v)), ['mech'], 'searches what a layer holds too')
    await page.fill('#a16 .ekLayQ', 'zzz')
    assert.equal(await page.$eval('#a16 .ekLayNoMatch', e => e.offsetHeight > 0), true)
    assert.deepEqual(page.errors, [])
  } finally { await page.close() }
})

test('A16 Layers: Save as opens the name field; empty is refused in words; Enter saves, Esc cancels; sets and Delete send their actions', async () => {
  const page = await open(LARGE)
  try {
    await a16(page)
    await page.$eval('#a16 .ekLaySave', b => b.click())
    assert.equal(await page.$eval('#a16 .ekLayName', e => e.hidden), false)
    assert.equal(await page.evaluate(() => document.activeElement.className), 'ekLayNmIn', 'the field takes the focus')
    await page.keyboard.press('Enter')
    assert.equal(await page.$eval('#a16 .ekLayWhy', e => e.hidden ? '' : e.textContent), 'Type a name for the set')
    await page.keyboard.type('  Ducts   only ')
    await page.keyboard.press('Enter')
    assert.equal(await page.$eval('#a16 .ekLayName', e => e.hidden), true, 'closed after saving')
    await page.$eval('#a16 .ekLaySave', b => b.click()); await page.keyboard.type('x'); await page.keyboard.press('Escape')
    assert.equal(await page.$eval('#a16 .ekLayName', e => e.hidden), true, 'Esc cancels')
    await page.$eval('#a16 [data-eklay="preset.apply"]', b => b.click()); await page.$eval('#a16 .ekLayDel', b => b.click()); await page.$eval('#a16 [data-eklay="layer.reset"]', b => b.click())
    assert.deepEqual(await page.evaluate(() => window.__ev), [{ action: 'preset.save', name: 'Ducts only' }, { action: 'preset.apply', presetId: 'pipes only' }, { action: 'preset.delete', presetId: 'pipes only' }, { action: 'layer.reset' }])
  } finally { await page.close() }
})

test('A16 Layers: fits 272 px in English and Arabic; 44 px rows on the phone', async () => {
  for (const lang of ['en', 'ar']) {
    const page = await open(LARGE, lang)
    try {
      await a16(page, lang, 272)
      assert.ok(await page.$eval('#a16', d => d.scrollWidth - d.clientWidth) <= 0, lang + ': no sideways scroll')
    } finally { await page.close() }
  }
  const ph = await open({ width: 390, height: 844 })
  try {
    await a16(ph, 'en', 360)
    assert.ok(await ph.$eval('#a16 .ekLayRow', r => r.getBoundingClientRect().height) >= 44)
  } finally { await ph.close() }
})

// Ticket A17 (reference K37e): the reading against its set point inside the A06 card
test('A17 chart: fills the card at 340 px and on the phone, in English and Arabic, with no sideways scroll', async () => {
  const at = h => new Date(Date.now() - (6 - h) * 3600000).toISOString()
  const cmp = { label: { en: 'Room temperature', ar: 'درجة حرارة الغرفة' }, unit: '°C', samples: [0, 1, 2, 3, 4, 5, 6].map(h => ({ at: at(h), actual: h === 3 ? null : 22 + h * 0.4, setpoint: 22 })) }
  for (const [vp, width, lang] of [[LARGE, 340, 'en'], [LARGE, 340, 'ar'], [{ width: 390, height: 844 }, 390, 'en']]) {
    const page = await open(vp, lang)
    try {
      for (const f of ['alarm-ui.js', 'card-ui.js', 'compare-ui.js']) await page.addScriptTag({ url: '/static/dashboard/js/ui/' + f })
      await setUi(page, true)
      const r = await page.evaluate(([a, al, c, wd, lg]) => {
        const host = document.querySelector('.dashboard-native-container'), d = document.createElement('div')
        d.style.cssText = `position:fixed; top:0; inset-inline-end:0; width:${wd}px; z-index:99999; background:var(--s2)`
        d.innerHTML = window.EKO_CARDUI.frame({ asset: a, alarms: [al], lang: lg, tab: 'analytics', body: '<div style="padding:12px 14px">' + window.EKO_CMPUI.html({ comparison: c, lang: lg, alarm: al }) + '</div>' })
        ;(host.querySelector('body') || host).appendChild(d)
        const svg = d.querySelector('.ekCmpSvg').getBoundingClientRect(), plot = d.querySelector('.ekCmpPlot').getBoundingClientRect()
        return { over: d.scrollWidth - d.clientWidth, w: svg.width, h: svg.height, inside: svg.left >= plot.left - 1 && svg.right <= plot.right + 1, dir: getComputedStyle(d.querySelector('.ekCmpPlot')).direction }
      }, [O2, { ...O2AL, raisedAt: Date.now() - 2 * 3600000 }, cmp, width, lang])
      assert.ok(r.over <= 0, `${lang} ${width}: sideways ${r.over}`); assert.ok(r.w > 200 && r.h > 80, JSON.stringify(r)); assert.ok(r.inside); assert.equal(r.dir, 'ltr', 'time runs left to right in Arabic too')
      assert.deepEqual(page.errors, [])
    } finally { await page.close() }
  }
})

// The manual preview (js/ui/preview.js): one console line turns the new UI on with sample data, before B wires it in
test('preview: every bar button opens its piece, actions show in the bar, Off removes it all', async () => {
  const page = await open(LARGE)
  try {
    await onV2(page)
    await page.evaluate(() => { const c = document.querySelector('.dashboard-native-container'); c.removeAttribute('data-ui') })
    await page.evaluate(() => { const s = document.createElement('script'); s.src = '/static/dashboard/js/ui/preview.js'; document.head.appendChild(s) })
    await page.waitForSelector('.ekPreviewBar')
    assert.equal(await page.$eval('.dashboard-native-container', c => c.getAttribute('data-ui')), 'v2')
    const press = v => page.$eval(`[data-ekprev="${v}"]`, b => b.click())
    await press('popup'); assert.ok(await page.$('.ekPop'), 'popup')
    await press('card'); assert.ok(await page.$('.ekPreviewPanel .ekAlBox'), 'card, Alarm tab')
    await page.$eval('.ekPreviewPanel [role="tab"][data-v="docs"]', b => b.click())
    assert.ok(await page.$('.ekPreviewPanel #ekAssetDetails'), 'the tab switches to Documents')
    assert.match(await page.textContent('.ekPreviewLast'), /card\.tab/)
    await press('card2'); assert.match(await page.textContent('.ekPreviewPanel'), /To be provided by the site/)
    await press('overview'); assert.ok(await page.$('.ekPreviewPanel .ekNN'))
    await press('layers'); await page.$eval('.ekPreviewPanel [data-v="mech"]', b => b.click())
    assert.match(await page.textContent('.ekPreviewLast'), /B receives: \{"type":"set-layer","groupId":"mech","visible":true\}/)
    await press('chart'); assert.ok(await page.$('.ekPreviewPanel .ekCmpSvg'))
    await press('off')
    assert.equal(await page.$('.ekPreviewBar, .ekPreviewPanel, .ekPop'), null)
    assert.equal(await page.$eval('.dashboard-native-container', c => c.getAttribute('data-ui')), null)
    assert.deepEqual(page.errors, [])
  } finally { await page.close() }
})

// Asset Register, the model collapsed (reference D148): a rail that says Model with the count in alarm, not a bare strip
test('Register: the collapsed model is a Model rail with the count in alarm; one press opens the model and is remembered', async () => {
  const page = await open(LAPTOP)
  try {
    await page.evaluate(() => { localStorage.setItem('eko-reg', 'min'); window.EKO.state.regMin = true; const d = document.querySelector('[data-act="cuDismiss"]'); if (d) d.click(); window.EKO.go('assets-register', 'assets', 'reg') })
    await page.waitForSelector('.regrail')
    assert.match(await page.textContent('.regrail'), /Model\s*\d+/)
    assert.equal(await page.$('.regmodelwrap'), null)
    await page.$eval('.regrailbtn', b => b.click())
    await page.waitForSelector('.regmodelwrap')
    const mw = await page.$eval('.regmodelwrap', e => e.getBoundingClientRect().width); assert.ok(mw >= 220, 'model width ' + mw)
    assert.equal(await page.evaluate(() => localStorage.getItem('eko-reg')), 'full')
    assert.deepEqual(page.errors, [])
  } finally { await page.close() }
})

// The alert standard's icon wherever the dashboard draws a priority (alert rows, the count ribbon, the building markers): every project,
// whether or not the new UI is on (client, 3 Dec: it is Core), solid with a white exclamation mark, and never a number on a marker
test('priority icons: the standard icon on every project, no count on a marker, the wall keeps its own', async () => {
  const page = await open(LAPTOP)
  try {
    for (const v2 of [true, false]) {
      await setUi(page, v2)
      const r = await page.evaluate(() => { const C = window.EKO_C, E = window.EKO
        return { crit: C.sevGlyph('critical', false, 16, true), high: C.sevGlyph('high', false, 16), med: C.sevGlyph('medium', false, 16), ack: C.sevGlyph('high', true, 16), cluster: C.sevGlyph('high', false, 20, true, 12), wall: C.sevGlyph('critical', false, 0),
          ribbon: C.ribbon(E, [{ sev: 'critical', ack: false }, { sev: 'high', ack: false }, { sev: 'medium', ack: false }]) } })
      assert.match(r.crit, /ekGl[^>]*data-sev="critical"[^]*#EF3348/, 'UI v2 ' + v2); assert.match(r.high, /#F97316/); assert.match(r.med, /#F5B800/)
      assert.match(r.ack, /data-ack="1"[^]*fill="none"/, 'acknowledged keeps the shape in outline'); assert.doesNotMatch(r.cluster, /<b>|\d+<\/(b|text)>/, 'no number on a marker')
      assert.match(r.wall, /viewBox="0 0 24 24"/, 'the wall draws its own size')
      assert.ok((r.ribbon.match(/class="ekGl"/g) || []).length >= 3, 'the count ribbon uses it too'); assert.doesNotMatch(r.ribbon, /viewBox="0 0 24 24"/, 'none of the old glyphs is left in it')
    }
    assert.deepEqual(page.errors, [])
  } finally { await page.close() }
})

// Client, 3 Dec (Core): on every project the LIVE / HISTORY strip on Energy and Spaces, its 24 h control a menu of the client's ranges,
// the window's Energy consumption on the Peak line; the Heat map's bar has the same menu; no reading card in the side panel; no strip elsewhere
for (const [name, cfg, v2] of [['Marsa', { projectId: 'p-marsa', site: { name: 'Marsa Al Arab', timezone: 'Asia/Dubai' }, basis: {} }, false], ['Hospital, new design', HOSPITAL, true]]) {
  test(`${name}: the strip with the range menu on Energy and Spaces, the same menu on the Heat map, none elsewhere`, async () => {
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } }), page = await ctx.newPage(); page.errors = []; page.on('pageerror', e => page.errors.push(String(e)))
    try {
      await page.addInitScript(([c, on]) => { window.INJECTED_PROJECT_CONFIG = { ...c }
        if (on) new MutationObserver(() => { const r = document.querySelector('.dashboard-native-container'); if (r && !r.dataset.ui) r.dataset.ui = 'v2' }).observe(document, { childList: true, subtree: true }) }, [cfg, v2])
      await page.goto(base + '/'); await page.waitForFunction(() => window.EKO && window.EKO.data && document.querySelector('#ekonav .nvi'))
      const at = async a => { await page.evaluate(x => { const d = document.querySelector('[data-act="cuDismiss"]'); if (d) d.click(); window.EKO.go(...x) }, a); await page.waitForTimeout(900)
        return page.evaluate(() => ({ strip: !!document.querySelector('.scrubbar .tlrng:not(.tlmet) .tlrsel'), oldBar: document.querySelectorAll('.ekEnergyBar').length, heatMenu: !!document.querySelector('.heatbar .ekTime .tlrsel'),
          panel: /Energy consumption/.test((document.querySelector('#modpanel, #assetpanel') || {}).innerText || '') })) }
      assert.deepEqual(await at(['energy', 'energy', null]), { strip: true, oldBar: 0, heatMenu: false, panel: false })
      await page.click('.scrubbar .tlrng:not(.tlmet) .tlrsel')
      assert.deepEqual(await page.$$eval('.tlmenu .tlmi', x => x.map(y => y.dataset.v)), ['6h', 'day', 'today', 'week', 'month', 'custom'])
      await page.click('.tlmi[data-v="week"]')
      assert.equal(await page.$('.tlmenu'), null, 'a pick closes the menu')
      assert.equal(await page.$eval('.scrubbar .tlrng:not(.tlmet) .tlrsel', b => b.textContent.trim()), 'Week')
      assert.match(await page.$eval('.tlcapE', e => e.textContent), /^Energy consumption /)
      /* client, 3 Dec: the Energy peak (not Peak Demand), and the metric in a menu like the range; Carbon emission from its own point */
      assert.doesNotMatch(await page.$eval('.tlcapP', e => e.textContent), /Peak [\d,.]+ kW/)
      /* Power and Carbon emission are both in the menu whatever the site has: with no Carbon reading it says so */
      await page.click('.tlmet .tlrsel')
      assert.deepEqual(await page.$$eval('.tlmet .tlmi', x => x.map(y => y.dataset.v)), ['kwh', 'co2'])
      assert.equal(await page.$eval('.tlmet .tlrsel', b => [...b.querySelectorAll('span')].map(s => s.textContent.trim()).join(' ')), 'Power kW')
      await page.click('.tlmet .tlmi[data-v="kwh"]')
      await page.evaluate(() => { const s = (window.EKO_DATA && window.EKO_DATA.marsa) || window.EKO.data, now = Date.now()
        s.medicalCarbonHours = Array.from({ length: 30 }, (_, i) => { const d = new Date(now - i * 36e5); return { day: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, hour: d.getHours(), kg: 50 + i % 7 } })
        window.EKO.set({}) })
      await page.click('.tlmet .tlrsel')
      assert.deepEqual(await page.$$eval('.tlmet .tlmi', x => x.map(y => y.dataset.v)), ['kwh', 'co2'])
      await page.click('.tlmet .tlmi[data-v="co2"]')
      assert.equal(await page.$('.tlmet .tlmenu'), null, 'a pick closes the menu')
      assert.match(await page.$eval('.tlcapP', e => e.textContent), /^Carbon emission [\d,.]+ kg CO₂ · Carbon peak /)
      await page.click('.tlmet .tlrsel'); await page.click('.tlmet .tlmi[data-v="kwh"]')
      await page.click('.scrubbar .tlrng:not(.tlmet) .tlrsel'); await page.click('.tlmi[data-v="custom"]')
      assert.equal(await page.$$eval('.tlmenu .tldates input[type="date"]', x => x.length), 2, 'Custom range shows its two dates, in the menu')
      await page.fill('.tlmenu [data-f="from"]', '2026-11-28'); await page.fill('.tlmenu [data-f="to"]', '2026-12-01')
      assert.equal(await page.$('.tlmenu'), null, 'both dates picked: the menu closes')
      assert.equal(await page.$eval('.scrubbar .tlrng:not(.tlmet) .tlrsel', b => b.textContent.trim()), '28/11 – 01/12')
      /* the Studio lifts the strip and it can be narrow: the model's toolbar still sits above it, never on it */
      await page.addStyleTag({ content: '.dashboard-native-container #vpmain .scrubbar{ bottom:72px !important; inset-inline:160px !important }' })
      await page.evaluate(() => window.EKO.set({})); await page.waitForTimeout(300)
      assert.ok(await page.evaluate(() => document.querySelector('#vbottom').getBoundingClientRect().bottom <= document.querySelector('.scrubbar').getBoundingClientRect().top), 'the toolbar clears the strip')
      assert.deepEqual(await at(['spaces', 'spaces', null]), { strip: false, oldBar: 0, heatMenu: false, panel: false }, 'Energy consumption belongs to Energy: no strip in Spaces')
      assert.deepEqual(await at(['heatmap', 'spaces', 'heat']), { strip: false, oldBar: 0, heatMenu: true, panel: false })
      /* the Heat map's own bar (client, 3 Dec): the measure is chosen in a menu at its start (Temperature, Occupancy ...), the panel's tabs' state */
      await page.click('.heatbar .hmpar .tlrsel')
      const ids = await page.$$eval('.hmpar .tlmi', x => x.map(y => y.dataset.v)); assert.ok(ids.includes('temp') && ids.includes('occ'), ids.join())
      /* the open menu lies over the model's toolbar, not behind it: every item is what a click on it would hit */
      assert.ok(await page.evaluate(() => [...document.querySelectorAll('.hmpar .tlmi')].every(i => { const r = i.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!(e && e.closest('.tlmi')) })), 'the menu is on top of the toolbar')
      await page.click('.hmpar .tlmi[data-v="occ"]')
      assert.equal(await page.evaluate(() => window.EKO.state.hmMode), 'occ'); assert.equal(await page.$('.hmpar .tlmenu'), null, 'a pick closes the menu')
      await page.click('.hmpar .tlrsel'); await page.click('.hmpar .tlmi[data-v="temp"]')
      /* the Heat map's bar in the strip's design: its menu stays inside the model; a window shows Play and a track of its steps */
      await page.click('.heatbar .ekTime .tlrsel')
      assert.ok(await page.evaluate(() => { const m = document.querySelector('.heatbar .ekTime .tlmenu').getBoundingClientRect(), v = document.querySelector('#vpmain').getBoundingClientRect(); return m.left >= v.left && m.right <= v.right }), 'the menu is inside the model')
      await page.click('.heatbar .ekTime .tlmi[data-v="today"]')
      assert.equal(await page.$eval('.heatbar .ekTime .tlrsel', b => b.textContent.trim()), 'Today')
      /* the curve, its ticks and the step track come from the history layer (data-map.js EKO_HEAT.series); the page here has none, so a stand-in */
      await page.evaluate(() => { window.EKO_HEAT = { apply() {}, count: () => 8, step: i => (i == null ? '' : 'step ' + i), today: () => '2026-12-03', earliest: () => '2026-11-03',
        series: () => ({ mode: 'temp', live: false, ticks: [5], band: [21, 25], step: null, pts: Array.from({ length: 8 }, (_, i) => ({ label: i * 3 + ':00', v: 22 + i * 0.3, out: i === 5 ? ['IS-01'] : [] })) }) }
        window.EKO.set({}) })
      assert.ok(await page.$('.heatbar .hmplaybtn') && await page.$('.heatbar .hmcurve svg path') && await page.$('.heatbar .hmcurve .hmtick'), 'Play, the curve and its tick')
      assert.match(await page.$eval('.heatbar .hmcap', e => e.innerText), /band 21 to 25[\s\S]*Curve: average of all rooms[\s\S]*Ticks: a room left its band \(1\)/)
      await page.$eval('.hmcurve input', i => { i.value = '2'; i.dispatchEvent(new Event('change', { bubbles: true })) })
      assert.equal(await page.evaluate(() => window.EKO.state.hmStep), 2)
      assert.ok(await page.$('.hmcurve .hmdot'), 'the step shows on the curve')
      assert.equal(await page.$eval('.heatbar .hmlivebtn', b => b.textContent.trim().length > 0), true, 'the LIVE pill')
      /* collapse: the bar folds to its time and legend, and opens again */
      await page.click('.heatbar .hmminbtn'); assert.equal(await page.$eval('.heatbar', e => e.dataset.min), '1')
      await page.click('.heatbar .hmminbtn'); assert.equal(await page.$eval('.heatbar', e => e.dataset.min), '0')
      /* the model's toolbar sits above the bar, never on it */
      await page.waitForTimeout(400)
      assert.ok(await page.evaluate(() => Math.round(document.querySelector('#vbottom').getBoundingClientRect().bottom) <= Math.round(document.querySelector('.heatbar').getBoundingClientRect().top) + 1), 'the toolbar clears the Heat map bar')
      assert.deepEqual(await at(['systems', 'systems', null]), { strip: false, oldBar: 0, heatMenu: false, panel: false })
      assert.deepEqual(page.errors, [])
    } finally { await ctx.close() }
  })
}

// Client, 3 Dec: the reference's info (i) button. The Energy panel's note and card texts are behind it, on every project; a hover
// shows the text in the popover (inside the dashboard, so it is themed), a click pins it, Escape closes it
for (const [name, cfg] of [['Marsa', { projectId: 'p-marsa', site: { name: 'Marsa Al Arab', timezone: 'Asia/Dubai' }, basis: {} }], ['Hospital', HOSPITAL]]) {
  test(`${name}: the Energy panel's explanations are behind info (i) buttons`, async () => {
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } }), page = await ctx.newPage(); page.errors = []; page.on('pageerror', e => page.errors.push(String(e)))
    try {
      await page.addInitScript(c => { window.INJECTED_PROJECT_CONFIG = { ...c } }, cfg)
      await page.goto(base + '/'); await page.waitForFunction(() => window.EKO && window.EKO.data && document.querySelector('#ekonav .nvi'))
      await page.evaluate(() => { const d = document.querySelector('[data-act="cuDismiss"]'); if (d) d.click(); window.EKO.go('energy', 'energy', null) }); await page.waitForTimeout(900)
      assert.equal(await page.$$eval('.optcard2 .opttip, .opthead .alcardm', x => x.length), 0, 'no paragraphs left on the panel')
      const keys = await page.$$eval('.ipop', x => x.map(y => y.dataset.ik)); assert.ok(keys.includes('optnote') && keys.some(k => /^optc/.test(k)), keys.join())
      await page.hover('.ipop[data-ik="optnote"]'); await page.waitForTimeout(450)
      assert.match(await page.$eval('#ekoinfo', e => e.textContent), /action to be taken/)
      assert.ok(await page.$eval('#ekoinfo', e => !!e.closest('.dashboard-native-container')), 'inside the dashboard: themed')
      await page.click('.ipop[data-ik="optnote"]'); assert.equal(await page.$eval('#ekoinfo', e => e.dataset.pin), '1')
      await page.keyboard.press('Escape'); assert.equal(await page.$eval('#ekoinfo', e => e.hidden), true)
      assert.deepEqual(page.errors, [])
    } finally { await ctx.close() }
  })
}
