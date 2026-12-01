import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

// Ticket A17 (reference K37e Analytics chart): a unit's reading against its set point, from B's EquipmentComparison.
const mod = { exports: {} }
vm.runInNewContext(fs.readFileSync(new URL('../static/dashboard/js/ui/compare-ui.js', import.meta.url), 'utf8'), { module: mod, window: {} })
const C0 = mod.exports
// the values carry left-to-right isolates (U+2066, U+2069) for Arabic; the checks read the text without them
const C = { ...C0, html: o => C0.html(o).replace(/[⁦⁩]/g, '') }
const at = h => new Date(2026, 10, 5, 8 + h, 0).toISOString()
const CMP = { label: { en: 'Room temperature', ar: 'درجة حرارة الغرفة' }, unit: '°C',
  samples: [[0, 22.4, 22], [1, 23.1, 22], [2, null, 22], [3, 24.0, 22], [4, 24.099999999, 22]].map(([h, actual, setpoint]) => ({ at: at(h), actual, setpoint })) }

test('the reading and the set point, the title, the legend in words, and one sentence for a screen reader', () => {
  const h = C.html({ comparison: CMP })
  assert.match(h, /<h3 class="apsec ekCmpT">Room temperature against its set point<\/h3>/)
  assert.match(h, /role="img" aria-label="Room temperature over the last 4 hours, now 24.1 °C · set point 22 °C"/)
  assert.match(h, /class="ekCmpSp"/); assert.match(h, /class="ekCmpLine"/)
  assert.match(h, /<i class="ekCmpLgL"><\/i>Room temperature <span class="tMono">24.1 °C<\/span>.*<i class="ekCmpLgS"><\/i>set point 22 °C/)
  assert.match(h, /<span>08:00<\/span><span>10:00<\/span><span>12:00<\/span>/)
})

test('a missing reading breaks the line (never drawn as 0); 0 is a reading', () => {
  const d = C.html({ comparison: CMP }).match(/d="([^"]+)" class="ekCmpLine"/)[1]
  assert.equal((d.match(/M/g) || []).length, 2, 'two pieces around the gap: ' + d)
  const zero = { ...CMP, samples: [{ at: at(0), actual: 0, setpoint: null }, { at: at(1), actual: 0, setpoint: null }] }
  const z = C.html({ comparison: zero })
  assert.match(z, /class="ekCmpLine"/, 'two zero readings still draw')
  assert.match(z, /now 0 °C/)
  assert.doesNotMatch(z, /ekCmpSp|set point/, 'no set point sent: no dashed line, the plain title')
  assert.match(z, /<h3 class="apsec ekCmpT">Room temperature<\/h3>/)
})

test('fewer than two readings: the title and a plain line, no chart', () => {
  const one = { ...CMP, samples: [{ at: at(0), actual: 21, setpoint: 22 }, { at: at(1), actual: null, setpoint: 22 }] }
  const h = C.html({ comparison: one })
  assert.match(h, /Not enough readings to draw a chart/); assert.doesNotMatch(h, /<svg/)
  assert.match(C.html({ comparison: { label: { en: 'X' }, samples: [] }, lang: 'ar' }), /لا توجد قراءات كافية/)
})

test('the alarm mark when it was raised inside the chart, in its priority colour; none before the window', () => {
  const h = C.html({ comparison: CMP, alarm: { sev: 'high', raisedAt: new Date(2026, 10, 5, 11, 0).getTime() } })
  assert.match(h, /class="ekCmpAl" style="stroke:var\(--sevHigh\)"/); assert.match(h, /alarm 11:00/)
  assert.doesNotMatch(C.html({ comparison: CMP, alarm: { sev: 'high', raisedAt: new Date(2026, 10, 5, 6, 0).getTime() } }), /ekCmpAl/)
})

test('each value with its unit is isolated left to right', () => assert.match(C0.html({ comparison: CMP, lang: 'ar' }), /نقطة الضبط ⁦22 °C⁩/))

test('Arabic words, the plot left to right; the samples sorted by time and unreadable times dropped', () => {
  const h = C.html({ comparison: CMP, lang: 'ar' })
  assert.match(h, /درجة حرارة الغرفة مقابل نقطة ضبطها/); assert.match(h, /نقطة الضبط 22 °C/); assert.match(h, /class="ekCmpPlot" dir="ltr"/)
  const p = C.points([{ at: at(2), actual: 1 }, { at: 'bad', actual: 2 }, { at: at(1), actual: 3 }])
  assert.deepEqual(p.map(x => x[1]), [3, 1])
})
