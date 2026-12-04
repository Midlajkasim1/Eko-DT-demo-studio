import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

// Ticket A07 (Ref 1.0 WP-CORE-02A, 02B, 05): the marker popup and the Overview right panel. Shapes: docs/ui-v2-data-contracts.md.
const win = {}
const load = file => { const mod = { exports: {} }; vm.runInNewContext(fs.readFileSync(new URL('../static/dashboard/js/ui/' + file, import.meta.url), 'utf8'), { module: mod, window: win }); return mod.exports }
win.EKO_ALUI = load('alarm-ui.js')
const POP = load('popup-ui.js'), OV = load('overview-ui.js')
const plain = x => JSON.parse(JSON.stringify(x))   // across the vm boundary

const NOW = new Date(2026, 10, 5, 10, 0).getTime(), H = 3600000
const O2 = { id: 'O2-LINE-1', tag: 'O2-LINE-1', nameEn: 'Oxygen line, Level 1', level: 'Level 1 · OXYGEN STORE 78' }
const o2al = { id: 'a1', asset: 'O2-LINE-1', sev: 'critical', fam: 'medgas', plainEn: 'Oxygen line pressure', raisedAt: NOW - H }

test('popup content: chip, source, close; name then tag; the point words and place; state line; Details and Create work order', () => {
  const h = POP.html({ asset: O2, alarm: o2al, now: NOW, site: { sourceWord: 'FIN' } })
  assert.match(h, /^<div class="ekPopTop"><span class="ekPri" data-sev="critical" data-ack="0">P1 · Critical<\/span> <span class="ekPri ekSrc">FIN<\/span><button[^>]*data-ekpop-close/)
  assert.match(h, /<div class="ekPopT" id="ekPopTitle">Oxygen line, Level 1 <span class="ekTag">O2-LINE-1<\/span><\/div>/)
  assert.match(h, /<div class="ekPopSub">Level 1 · OXYGEN STORE 78<\/div><div class="ekPopState">Not acknowledged in EKO<\/div><div class="ekPopWhat">Oxygen line pressure<\/div>/, 'the reference order: place, state, then what is wrong')
  const rich = POP.html({ asset: { ...O2, typeEn: 'Fan coil unit' }, alarm: { ...o2al, techEn: 'Room 25.2 °C · set point 21.0 °C' }, now: NOW })
  assert.match(rich, /<div class="ekPopT"[^>]*>[^]*?<\/div><div class="ekPopSub">Fan coil unit<\/div>/); assert.match(rich, /<div class="ekPopRead tMono">Room 25.2 °C · set point 21.0 °C<\/div>/)
  assert.match(h, /data-ekact="card.open"[^>]*>Details<\/button><button[^>]*data-ekact="wo.raise"[^>]*>Create work order</)
  const wo = POP.html({ asset: O2, alarm: { ...o2al, wo: { id: 'WO-5125', status: 'Assigned' } }, now: NOW })
  assert.match(wo, /data-ekact="wo.view"[^>]*data-v="WO-5125">WO-5125 · Assigned</)
  assert.doesNotMatch(wo, /Create work order/, 'the open work order chip takes the place of Create work order')
  assert.match(POP.html({ asset: { ...O2, modelEl: false }, alarm: o2al, now: NOW }), /Sensor point, shown at its room/)
  assert.doesNotMatch(POP.html({ asset: { ...O2, modelEl: false }, alarm: o2al, now: NOW }), /not a model element/)
})

test('placement: beside the marker on the end side, else the other side; the dragged offset kept; inside the free area', () => {
  const area = { left: 200, top: 50, right: 1100, bottom: 850 }, size = { w: 300, h: 160 }
  assert.deepEqual(plain(POP.place({ x: 500, y: 400 }, size, area)), { x: 528, y: 320 }, 'to the right in English')
  assert.deepEqual(plain(POP.place({ x: 1000, y: 400 }, size, area)), { x: 672, y: 320 }, 'no room on the right: to the left')
  assert.deepEqual(plain(POP.place({ x: 700, y: 400 }, size, area, null, true)), { x: 372, y: 320 }, 'Arabic: the end side is the left')
  assert.deepEqual(plain(POP.place({ x: 500, y: 400 }, size, area, { x: 200, y: -100 })), { x: 700, y: 300 }, 'the dragged offset stays')
  assert.deepEqual(plain(POP.place({ x: 500, y: 400 }, size, area, { x: 900, y: 900 })), { x: 786, y: 676 }, 'clamped inside the free area')
})

test('the leader line runs to the nearest edge; none when the marker is under the popup', () => {
  const box = { x: 600, y: 300, w: 300, h: 160 }
  assert.deepEqual(plain(POP.lead({ x: 500, y: 380 }, box).to), [600, 380], 'marker on the side: the near side')
  assert.deepEqual(plain(POP.lead({ x: 700, y: 600 }, box).to), [700, 460], 'marker below: the bottom edge')
  assert.deepEqual(plain(POP.lead({ x: 700, y: 100 }, box).to), [700, 300], 'marker above: the top edge')
  assert.equal(POP.lead({ x: 700, y: 350 }, box), null)
  assert.match(POP.lead({ x: 500, y: 380 }, box).d, /^M500 380 Q/)
})

test('a plain click closes the popup; orbit, Shift pan, right drag and a second pointer do not', () => {
  const d = { x: 100, y: 100, button: 0 }
  assert.equal(POP.isPlainClick(d, { x: 103, y: 102 }), true)
  assert.equal(POP.isPlainClick(d, { x: 110, y: 100 }), false, 'moved: an orbit')
  assert.equal(POP.isPlainClick({ ...d, shiftKey: true }, { x: 100, y: 100 }), false, 'Shift: pan')
  assert.equal(POP.isPlainClick({ ...d, button: 2 }, { x: 100, y: 100 }), false, 'right button: pan')
  assert.equal(POP.isPlainClick({ ...d, isPrimary: false }, { x: 100, y: 100 }), false, 'a second finger: pinch')
})

test('Not normal now: one row per unit, worst then oldest, back to normal never, shelved last; the worse alarm and the count', () => {
  const alarms = [
    { id: '1', asset: 'FCU', sev: 'high', raisedAt: NOW - 2 * H }, { id: '2', asset: 'FCU', sev: 'medium', raisedAt: NOW - 5 * H },
    { id: '3', asset: 'O2', sev: 'critical', raisedAt: NOW - H }, { id: '4', asset: 'FR', sev: 'high', raisedAt: NOW - 3 * H },
    { id: '5', asset: 'DOOR', sev: 'critical', raisedAt: NOW - H, shelved: { until: NOW + H } }, { id: '6', asset: 'AHU', sev: 'high', normal: NOW }]
  assert.deepEqual(plain(OV.rows(alarms)).map(r => [r.assetId, r.alarm.id, r.count, r.shelved]),
    [['O2', '3', 1, false], ['FR', '4', 1, false], ['FCU', '1', 2, false], ['DOOR', '5', 1, true]])
  const h = OV.notNormal({ alarms, assets: { O2 }, lang: 'en' })
  assert.match(h, /data-asset="FCU">.*·\s2 alarms<\/span>/)
  assert.match(h, /data-shelved="1"><span class="ekPriIc" aria-hidden="true"><\/span>.*Shelved until 11:00/)
  assert.doesNotMatch(h, /AHU/)
  assert.match(OV.notNormal({ alarms: [] }), /No equipment out of its normal state/)
})

test('Alarms by system: each system with alarms, worst first; the others in one All clear line', () => {
  const alarms = [o2al, { id: 'f1', asset: 'FCU L2-01', sev: 'high', fam: 'ahu' }, { id: 'f2', asset: 'RH-02', sev: 'medium', fam: 'ahu' },
    { id: 'f3', asset: 'AHU-1', sev: 'medium', fam: 'heat' }, { id: 'n', asset: 'X', sev: 'high', fam: 'elec', normal: NOW }]
  const h = OV.bySystem({ alarms, assets: { 'O2-LINE-1': O2 } })
  assert.deepEqual([...h.matchAll(/<span class="ekSysT">([^<]+)<\/span><span class="ekSysN">([^<]+)<\/span><span class="ekSysW">([^<]+)</g)].map(m => m.slice(1)),
    [['Medical gases', '1 alarm', 'Oxygen line, Level 1'], ['HVAC', '3 alarms', 'FCU L2-01, RH-02 and 1 more']])
  assert.match(h, /All clear: Electrical, Fire and life safety, Security/)
  assert.match(OV.bySystem({ alarms, lang: 'ar' }), /الإنذارات حسب النظام/)
})

// Client, 3 Dec: the reference's info (i) button beside the Overview's two headings (K42b), in both languages; none without the popover
test('Not normal now and Alarms by system carry an info (i) button beside their heading', () => {
  const O2b = { id: 'O2-LINE-1', tag: 'O2-LINE-1', nameEn: 'Oxygen line', level: 'Level 1' }
  const als = [{ id: 'a1', asset: 'O2-LINE-1', sev: 'critical', fam: 'medgas', plainEn: 'Oxygen line pressure', raisedAt: NOW - H }]
  assert.doesNotMatch(OV.notNormal({ alarms: als, assets: { O2: O2b }, lang: 'en' }), /ipop/, 'no popover module: no button')
  win.EKO_TIP = { info: (text, key, label) => `<button class="ipop" data-ik="${key}" aria-label="${label}" data-info="${text.slice(0, 20)}"></button>` }
  const nn = OV.notNormal({ alarms: als, assets: { 'O2-LINE-1': O2b }, lang: 'en' }), sys = OV.bySystem({ alarms: als, assets: { 'O2-LINE-1': O2b }, lang: 'en' })
  assert.match(nn, /Not normal now<\/span><b class="ekNNCount">1<\/b><button class="ipop" data-ik="k42b-nn" aria-label="About this figure" data-info="Each piece of equip/)
  assert.match(sys, /Alarms by system<\/span><button class="ipop" data-ik="k42b-sys" aria-label="About this figure" data-info="Active alarm counts /)
  assert.match(OV.bySystem({ alarms: als, assets: { 'O2-LINE-1': O2b }, lang: 'ar' }), /aria-label="عن هذا الرقم"/)
  delete win.EKO_TIP
})
