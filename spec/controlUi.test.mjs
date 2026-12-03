import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

// The Control tab (WP-MED-07/08, reference K41a controller card) on the points B's point_control policy matched by keyword.
// DashboardData.writePoint is B's write (POST /api/fin/point-write); here a stand-in that records the writes.
function load(answer) {
  const writes = [], win = { EKO: { set() {} }, DashboardData: { writePoint: async (id, action, value) => { writes.push([id, action, value]); return answer(id, action, value) } } }
  const mod = { exports: {} }; vm.runInNewContext(fs.readFileSync(new URL('../static/dashboard/js/ui/control-ui.js', import.meta.url), 'utf8'), { module: mod, window: win })
  return { C: mod.exports, writes }
}
const pts = () => [
  { id: 'sp', navName: 'Room set point', currentValue: '21.0 °C', control: { role: 'setpoint', min: 18, max: 28, step: 0.5, unit: '°C' } },
  { id: 'run', navName: 'Fan STS', bool: true, text: 'On', control: { role: 'status', options: [{ value: true, label: 'On' }, { value: false, label: 'Off' }], manual: true } },
  { id: 'spd', navName: 'Fan speed', text: 'Auto', control: { role: 'choice', options: [{ value: 'Auto', label: 'Auto' }, { value: 'High', label: 'High' }] } },
  { id: 'ro', navName: 'Room temp', currentValue: '25.2 °C' }]
const plainText = h => h.replace(/<[^>]+>/g, ' ').replace(/[\u2066\u2069]/g, '').replace(/\s+/g, ' ')
const btn = (pt, act, v) => ({ getAttribute: k => ({ 'data-pt': pt, 'data-ekctl': act, 'data-v': v })[k] })

test('the card: title with the unit, one block per controlled point (not the read only ones), a manual point offers Release', () => {
  const { C } = load(() => ({ ok: true, data: {} })), h = C.html({ assetId: 'FCU_03', tag: 'FCU_03', points: pts() })
  const t = plainText(h)
  assert.match(t, /Controls · FCU_03/); assert.match(t, /1 manual/)
  assert.match(t, /Live · BMS/); assert.match(t, /− 18 28 21\.0 °C set point \+/, 'the dial: its range, the value, the unit')
  assert.match(t, /▲ Room 25\.2 °C · 4\.2 above set point/, 'the room against the set point'); assert.match(t, /Allowed 18\.0 to 28\.0 °C/)
  assert.match(h, /<svg viewBox="0 0 200 200" class="ekCtlG"/); assert.equal((h.match(/class="ekCtlTk on/g) || []).length > 0, true, 'ticks lit up to the value')
  assert.match(h, /role="switch" aria-checked="true" aria-label="Fan STS" data-on="true" data-ekctl="choose" data-pt="run" data-v="false"/, 'on/off is a switch')
  assert.match(h, /data-pt="spd" data-v="&quot;Auto&quot;" data-on="true" data-live="true"/, 'the value the unit has now carries the dot')
  assert.match(h, /data-ekctl="release" data-pt="run"/); assert.doesNotMatch(h, /data-pt="spd"[^>]*data-ekctl="release"/)
  assert.doesNotMatch(t, /Room temp/, 'a point without control is not on the Control tab')
  assert.match(plainText(C.html({ assetId: 'X', points: [pts()[3]] })), /Not set up for control/)
})

test('a change is held until Apply: "New 21.5 °C, not applied · now 21.0 °C", the bar counts it; Cancel drops it', () => {
  const { C } = load(() => ({ ok: true, data: {} })), o = { assetId: 'FCU_03', tag: 'FCU_03', points: pts() }
  C.html(o); C.ACT.step(btn('sp', 'step', '1'))
  let t = plainText(C.html(o))
  assert.match(t, /New 21\.5 °C, not applied · now 21\.0 °C/); assert.match(t, /1 change Cancel Apply/)
  C.ACT.step(btn('sp', 'step', '-1')); assert.doesNotMatch(plainText(C.html(o)), /not applied/, 'back to the value it has: nothing held')
  C.ACT.step(btn('sp', 'step', '1')); C.ACT.cancel(); assert.doesNotMatch(plainText(C.html(o)), /not applied/)
  for (let i = 0; i < 30; i++) C.ACT.step(btn('sp', 'step', '1'))
  assert.match(plainText(C.html(o)), /New 28\.0 °C/, 'never above the allowed maximum')
})

test('Apply writes through writePoint; the BMS confirmed shows Applied with Undo; Undo writes the old value back', async () => {
  const { C, writes } = load((id, a, v) => ({ ok: true, data: { confirmed: true, currentValue: v + ' °C' } })), o = { assetId: 'FCU_03', tag: 'FCU_03', points: pts() }
  C.html(o); C.ACT.step(btn('sp', 'step', '1')); await C.ACT.apply()
  assert.deepEqual(JSON.parse(JSON.stringify(writes)), [['sp', 'set', 21.5]])
  const t = plainText(C.html(o)); assert.match(t, /Applied \d\d:\d\d · The BMS confirmed Undo/)
  await C.ACT.undo(btn('sp', 'undo')); assert.deepEqual(JSON.parse(JSON.stringify(writes.at(-1))), ['sp', 'set', 21])
})

test('turning the unit off asks first; a refusal from the backend is shown with its reason; Release writes auto', async () => {
  const { C, writes } = load((id, a) => a === 'auto' ? { ok: true, data: { confirmed: true } } : { ok: false, status: 403, error: 'Point not allowed for control' })
  const o = { assetId: 'FCU_03', tag: 'FCU_03', points: pts() }
  C.html(o); C.ACT.choose(btn('run', 'choose', 'false')); await C.ACT.apply()
  assert.equal(writes.length, 0, 'nothing sent before the confirm'); assert.match(plainText(C.html(o)), /Turn FCU_03 off\? Cancel Confirm/)
  await C.ACT.askYes(); assert.deepEqual(JSON.parse(JSON.stringify(writes)), [['run', 'set', false]])
  assert.match(plainText(C.html(o)), /Not applied · Point not allowed for control/)
  await C.ACT.release(btn('run', 'release')); assert.deepEqual(JSON.parse(JSON.stringify(writes.at(-1))), ['run', 'auto', null])
  assert.match(plainText(C.html(o)), /Released \d\d:\d\d · back to the BMS program/)
})

test('another unit drops the held changes; Arabic words', () => {
  const { C } = load(() => ({ ok: true, data: {} }))
  C.html({ assetId: 'A', points: pts() }); C.ACT.step(btn('sp', 'step', '1'))
  assert.doesNotMatch(plainText(C.html({ assetId: 'B', points: pts() })), /not applied/)
  assert.match(plainText(C.html({ assetId: 'B', tag: 'FCU_03', points: pts(), lang: 'ar' })), /التحكم · FCU_03.*يدوي: 1.*المسموح من 18\.0 إلى 28\.0/)
})
